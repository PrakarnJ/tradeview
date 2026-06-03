from fastapi import APIRouter, Query
from services.yahoo import fetch_quote

router = APIRouter()

MAX_SYMBOLS = 200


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
