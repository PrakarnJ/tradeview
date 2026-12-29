from fastapi import APIRouter, Query, HTTPException
import yfinance as yf

from services.cache import TTLCache, MISS

router = APIRouter()

# Cached value may legitimately be None (no upcoming earnings) — use MISS.
_cache = TTLCache(max_entries=512)
_TTL = 3600  # 1 hour


def _num(v) -> float | None:
    try:
        f = float(v)
        return None if f != f else round(f, 4)  # reject NaN
    except (TypeError, ValueError):
        return None


def _parse_calendar(cal) -> dict | None:
    if cal is None:
        return None

    # Newer yfinance may return a DataFrame — flatten to dict
    if hasattr(cal, 'iloc'):
        try:
            cal = {str(k): v for k, v in cal.iloc[:, 0].items()}
        except Exception:
            cal = cal.to_dict() if hasattr(cal, 'to_dict') else {}

    if not isinstance(cal, dict) or not cal:
        return None

    # Parse earnings date — may be a list, Timestamp, or string
    ed_raw = cal.get("Earnings Date") or cal.get("earningsDate")
    earnings_date = None
    if ed_raw is not None:
        if isinstance(ed_raw, (list, tuple)):
            ed_raw = ed_raw[0] if ed_raw else None
        if ed_raw is not None:
            try:
                earnings_date = ed_raw.isoformat() if hasattr(ed_raw, 'isoformat') else str(ed_raw)
            except Exception:
                pass

    return {
        "earnings_date":    earnings_date,
        "eps_estimate":     _num(cal.get("Earnings Average") or cal.get("epsAverage")),
        "eps_low":          _num(cal.get("Earnings Low")     or cal.get("epsLow")),
        "eps_high":         _num(cal.get("Earnings High")    or cal.get("epsHigh")),
        "revenue_estimate": _num(cal.get("Revenue Average")  or cal.get("revenueAverage")),
        "revenue_low":      _num(cal.get("Revenue Low")      or cal.get("revenueLow")),
        "revenue_high":     _num(cal.get("Revenue High")     or cal.get("revenueHigh")),
    }


@router.get("/earnings")
def get_earnings(symbol: str = Query(..., description="Ticker symbol")):
    cached = _cache.get(symbol, MISS)
    if cached is not MISS:
        return {"symbol": symbol, "earnings": cached}

    try:
        cal = yf.Ticker(symbol).calendar
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"yfinance error: {e}")

    result = _parse_calendar(cal)
    _cache.set(symbol, result, _TTL)
    return {"symbol": symbol, "earnings": result}
