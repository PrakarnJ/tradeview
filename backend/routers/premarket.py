from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, Query
import yfinance as yf

from services.cache import TTLCache

router = APIRouter()

_cache = TTLCache(max_entries=512)
_TTL = 60  # 60-second cache — pre-market price changes frequently

# Batch requests fetch uncached symbols in parallel here, so a 20-symbol
# watchlist costs one API request and one anyio thread instead of twenty.
_POOL = ThreadPoolExecutor(max_workers=8, thread_name_prefix="premarket")

_MAX_BATCH = 30


def _fetch(symbol: str) -> dict:
    cached = _cache.get(symbol)
    if cached is not None:
        return cached

    try:
        info = yf.Ticker(symbol).info
        market_state = info.get("marketState", "UNKNOWN")

        pre_price = info.get("preMarketPrice")
        pre_change = info.get("preMarketChange")
        pre_change_pct = info.get("preMarketChangePercent")
        pre_time = info.get("preMarketTime")

        if pre_price is not None:
            result = {
                "symbol": symbol,
                "available": True,
                "session": "PRE",
                "price": round(float(pre_price), 4),
                "change": round(float(pre_change or 0), 4),
                "change_pct": round(float(pre_change_pct or 0), 2),
                "time": pre_time,
                "market_state": market_state,
            }
        else:
            result = {
                "symbol": symbol,
                "available": False,
                "market_state": market_state,
            }
    except Exception:
        result = {"symbol": symbol, "available": False, "market_state": "UNKNOWN"}

    _cache.set(symbol, result, _TTL)
    return result


@router.get("/premarket")
def get_premarket(symbol: str = Query(..., description="Ticker symbol")):
    return _fetch(symbol)


@router.get("/premarket-batch")
def get_premarket_batch(
    symbols: str = Query(..., description="Comma-separated ticker symbols"),
):
    syms = [s.strip().upper() for s in symbols.split(",") if s.strip()][:_MAX_BATCH]
    if not syms:
        return {"data": {}}
    results = list(_POOL.map(_fetch, syms))
    return {"data": dict(zip(syms, results))}
