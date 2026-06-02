import time
from fastapi import APIRouter, Query, HTTPException
import yfinance as yf

router = APIRouter()

_cache: dict[str, tuple[float, dict]] = {}
_TTL = 3600  # 1 hour — fundamentals change slowly


def _get(symbol: str) -> dict | None:
    entry = _cache.get(symbol)
    if entry and time.time() < entry[0]:
        return entry[1]
    return None


def _set(symbol: str, data: dict) -> None:
    _cache[symbol] = (time.time() + _TTL, data)


def _pct(v) -> float | None:
    return round(v * 100, 2) if v is not None else None


def _round(v, n=2) -> float | None:
    return round(float(v), n) if v is not None else None


@router.get("/fundamentals")
async def get_fundamentals(symbol: str = Query(..., description="Ticker symbol")):
    cached = _get(symbol)
    if cached is not None:
        return cached

    try:
        info = yf.Ticker(symbol).info
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"yfinance error: {e}")

    if not info or info.get("trailingPE") is None and info.get("marketCap") is None:
        raise HTTPException(status_code=404, detail=f"No fundamental data for {symbol}")

    result = {
        "symbol": symbol,
        "name": info.get("longName") or info.get("shortName"),
        "sector": info.get("sector"),
        "industry": info.get("industry"),
        "description": info.get("longBusinessSummary"),
        "employees": info.get("fullTimeEmployees"),
        "website": info.get("website"),
        "valuation": {
            "market_cap":      info.get("marketCap"),
            "enterprise_value":info.get("enterpriseValue"),
            "trailing_pe":     _round(info.get("trailingPE")),
            "forward_pe":      _round(info.get("forwardPE")),
            "peg_ratio":       _round(info.get("pegRatio")),
            "price_to_sales":  _round(info.get("priceToSalesTrailing12Months")),
            "price_to_book":   _round(info.get("priceToBook")),
            "ev_to_ebitda":    _round(info.get("enterpriseToEbitda")),
        },
        "profitability": {
            "gross_margin":    _pct(info.get("grossMargins")),
            "operating_margin":_pct(info.get("operatingMargins")),
            "net_margin":      _pct(info.get("profitMargins")),
            "roe":             _pct(info.get("returnOnEquity")),
            "roa":             _pct(info.get("returnOnAssets")),
            "eps_ttm":         _round(info.get("trailingEps")),
            "eps_forward":     _round(info.get("forwardEps")),
        },
        "growth": {
            "revenue_growth_yoy":        _pct(info.get("revenueGrowth")),
            "earnings_growth_yoy":       _pct(info.get("earningsGrowth")),
            "earnings_quarterly_growth": _pct(info.get("earningsQuarterlyGrowth")),
        },
        "health": {
            "total_cash":          info.get("totalCash"),
            "total_debt":          info.get("totalDebt"),
            "free_cash_flow":      info.get("freeCashflow"),
            "operating_cash_flow": info.get("operatingCashflow"),
            "debt_to_equity":      _round(info.get("debtToEquity")),
            "current_ratio":       _round(info.get("currentRatio")),
        },
        "market": {
            "beta":               _round(info.get("beta")),
            "fifty_two_week_high":_round(info.get("fiftyTwoWeekHigh")),
            "fifty_two_week_low": _round(info.get("fiftyTwoWeekLow")),
            "avg_volume":         info.get("averageVolume"),
            "dividend_yield":     _pct(info.get("dividendYield")),
            "payout_ratio":       _pct(info.get("payoutRatio")),
        },
    }

    _set(symbol, result)
    return result
