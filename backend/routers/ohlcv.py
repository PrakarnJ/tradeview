from fastapi import APIRouter, Query, HTTPException
from services.yahoo import fetch_ohlcv, fetch_quote
from services.intervals import INTERVAL_CONFIG, VALID_INTERVALS

router = APIRouter()


@router.get("/ohlcv")
async def get_ohlcv(
    symbol: str = Query(..., description="Ticker symbol"),
    period: str = Query("1y"),
    interval: str = Query("1d"),
):
    if interval not in VALID_INTERVALS:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid interval '{interval}'. Valid: {sorted(VALID_INTERVALS)}",
        )
    valid_periods = INTERVAL_CONFIG[interval]["valid_periods"]
    if period not in valid_periods:
        raise HTTPException(
            status_code=422,
            detail=f"Period '{period}' not valid for interval '{interval}'. Valid: {valid_periods}",
        )
    data = fetch_ohlcv(symbol.upper(), period, interval)
    return {"symbol": symbol.upper(), "period": period, "interval": interval, "data": data}


@router.get("/quote")
async def get_quote(symbol: str = Query(..., description="Ticker symbol")):
    quote = fetch_quote(symbol.upper())
    if quote is None:
        return {"symbol": symbol.upper(), "quote": None}
    return {"symbol": symbol.upper(), "quote": quote}
