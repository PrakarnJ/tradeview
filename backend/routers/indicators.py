from fastapi import APIRouter, Query, HTTPException
from services.yahoo import fetch_ohlcv
from services.indicators import compute_indicators
from services.intervals import INTERVAL_CONFIG, VALID_INTERVALS

router = APIRouter()


@router.get("/indicators")
async def get_indicators(
    symbol: str = Query(...),
    period: str = Query("1y"),
    interval: str = Query("1d"),
    indicators: str = Query(..., description="Comma-separated: sma_20,ema_50,bbands,rsi,macd"),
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
    bars = fetch_ohlcv(symbol.upper(), period, interval)
    if not bars:
        return {"symbol": symbol.upper(), "indicators": {}}

    indicator_list = [i.strip() for i in indicators.split(",") if i.strip()]
    computed = compute_indicators(bars, indicator_list)
    return {"symbol": symbol.upper(), "indicators": computed}
