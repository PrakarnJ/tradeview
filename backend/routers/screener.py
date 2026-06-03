from fastapi import APIRouter, Query
from services.yahoo import fetch_quote
from services.tradingview import fetch_tv_ratings, is_rate_limited

router = APIRouter()

MAX_SYMBOLS = 200
MAX_TV_SYMBOLS = 50


@router.get("/screener")
async def screener(symbols: str = Query(..., description="Comma-separated ticker symbols")):
    symbol_list = [s.strip().upper() for s in symbols.split(",") if s.strip()][:MAX_SYMBOLS]

    results = []
    for symbol in symbol_list:
        try:
            q = fetch_quote(symbol)
            if q:
                results.append({
                    "symbol": symbol,
                    "close":      q["close"],
                    "change":     q["change"],
                    "change_pct": q["change_pct"],
                    "volume":     q["volume"],
                })
        except Exception:
            continue

    return {"results": results}


@router.get("/tv-ratings")
async def tv_ratings(symbols: str = Query(..., description="Comma-separated ticker symbols")):
    symbol_list = [s.strip().upper() for s in symbols.split(",") if s.strip()][:MAX_TV_SYMBOLS]
    ratings = await fetch_tv_ratings(symbol_list)
    return {"ratings": ratings, "rate_limited": is_rate_limited()}
