import logging
import time
from datetime import datetime
from typing import Any

import pandas as pd
import yfinance as yf

from services.cache import TTLCache
from services.intervals import INTERVAL_CONFIG

logger = logging.getLogger(__name__)

_cache = TTLCache(max_entries=1024)

_DEFAULT_TTL = 900

# Negative-cache TTL: empty/failed fetches are cached briefly so that an
# upstream outage or rate limit doesn't turn every downstream request
# (ohlcv, indicators, sr-analysis, signal-scan ×50) into a fresh retry.
_EMPTY_TTL = 45


def _ttl(interval: str) -> int:
    return INTERVAL_CONFIG.get(interval, {}).get("ttl_seconds", _DEFAULT_TTL)


def _cache_key(symbol: str, period: str, interval: str) -> str:
    return f"{symbol}:{period}:{interval}"


def _get_cached(key: str) -> Any | None:
    return _cache.get(key)


def _set_cache(key: str, data: Any, ttl: int) -> None:
    _cache.set(key, data, ttl)


def _df_to_bars(df: pd.DataFrame) -> list[dict]:
    result = []
    for ts, row in df.iterrows():
        if hasattr(ts, "timestamp"):
            unix_ts = int(ts.timestamp())
        else:
            unix_ts = int(datetime.fromisoformat(str(ts)).timestamp())
        result.append({
            "time": unix_ts,
            "open": round(float(row["Open"]), 4),
            "high": round(float(row["High"]), 4),
            "low": round(float(row["Low"]), 4),
            "close": round(float(row["Close"]), 4),
            "volume": int(row["Volume"]),
        })
    return result


def fetch_ohlcv(symbol: str, period: str = "1y", interval: str = "1d") -> list[dict]:
    key = _cache_key(symbol, period, interval)
    cached = _get_cached(key)
    if cached is not None:
        return cached

    try:
        df = yf.download(
            symbol,
            period=period,
            interval=interval,
            auto_adjust=True,
            progress=False,
        )
        if df.empty:
            _set_cache(key, [], _EMPTY_TTL)
            return []

        # Flatten MultiIndex columns (yfinance >= 0.2.x)
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)

        df = df[["Open", "High", "Low", "Close", "Volume"]].dropna()
        df = df[~df.index.duplicated(keep="last")].sort_index()

        result = _df_to_bars(df)
        _set_cache(key, result, _ttl(interval))
        return result
    except Exception as exc:
        logger.warning("yfinance fetch failed for %s: %s", key, exc)
        _set_cache(key, [], _EMPTY_TTL)
        return []


def fetch_quote(symbol: str) -> dict | None:
    bars = fetch_ohlcv(symbol, period="5d", interval="1d")
    if len(bars) < 2:
        return bars[-1] if bars else None
    last = bars[-1]
    prev = bars[-2]
    change = last["close"] - prev["close"]
    change_pct = (change / prev["close"]) * 100 if prev["close"] else 0
    return {**last, "change": round(change, 4), "change_pct": round(change_pct, 2)}
