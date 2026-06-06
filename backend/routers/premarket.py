import time
from fastapi import APIRouter, Query
import yfinance as yf

router = APIRouter()

_cache: dict[str, tuple[float, dict]] = {}
_TTL = 60  # 60-second cache — pre-market price changes frequently


def _get(symbol: str) -> dict | None:
    entry = _cache.get(symbol)
    if entry and time.time() < entry[0]:
        return entry[1]
    return None


@router.get("/premarket")
def get_premarket(symbol: str = Query(..., description="Ticker symbol")):
    cached = _get(symbol)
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

    _cache[symbol] = (time.time() + _TTL, result)
    return result
