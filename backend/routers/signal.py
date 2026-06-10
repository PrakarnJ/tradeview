import time
from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, Query

from services.yahoo import fetch_ohlcv
from services.indicators import compute_ema, compute_rsi, compute_macd

router = APIRouter()

_cache: dict[str, tuple[float, dict]] = {}
_CACHE_TTL = 300  # 5 minutes


def _scan_symbol(symbol: str) -> dict:
    now = time.time()
    cached = _cache.get(symbol)
    if cached and now < cached[0]:
        return cached[1]

    try:
        bars = fetch_ohlcv(symbol, "6mo", "1d")
        if len(bars) < 35:
            raise ValueError("insufficient data")

        ema12 = compute_ema(bars, 12)
        ema26 = compute_ema(bars, 26)
        rsi   = compute_rsi(bars, 14)
        macd  = compute_macd(bars, 12, 26, 9)

        if not (ema12 and ema26 and rsi and macd):
            raise ValueError("indicator computation failed")

        e12 = ema12[-1]["value"]
        e26 = ema26[-1]["value"]
        r   = rsi[-1]["value"]
        m   = macd[-1]["macd"]
        s   = macd[-1]["signal"]

        bull = int(e12 > e26) + int(50 < r < 70) + int(m > s)
        bear = int(e12 < e26) + int(r < 50 or r > 70) + int(m < s)

        if bull >= 2:
            result: dict = {"signal": "BUY",     "strength": bull}
        elif bear >= 2:
            result        = {"signal": "SELL",    "strength": bear}
        else:
            result        = {"signal": "NEUTRAL", "strength": max(bull, bear)}

    except Exception:
        result = {"signal": "NEUTRAL", "strength": 0}

    _cache[symbol] = (now + _CACHE_TTL, result)
    return result


@router.get("/signal-scan")
def signal_scan(symbols: str = Query(..., description="Comma-separated ticker symbols")):
    syms = [s.strip().upper() for s in symbols.split(",") if s.strip()][:50]
    if not syms:
        return {"signals": {}}
    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = {sym: executor.submit(_scan_symbol, sym) for sym in syms}
    return {"signals": {sym: fut.result() for sym, fut in futures.items()}}
