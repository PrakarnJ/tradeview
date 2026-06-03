import time
import datetime
from fastapi import APIRouter, Query, HTTPException
import yfinance as yf

router = APIRouter()

_cache: dict[str, tuple[float, list]] = {}
_TTL = 300  # 5 minutes


def _to_ts(v) -> int | None:
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return int(v)
    try:
        return int(datetime.datetime.fromisoformat(str(v).replace("Z", "+00:00")).timestamp())
    except Exception:
        return None


def _parse_item(item: dict) -> dict | None:
    # yfinance wraps newer items under a "content" key
    n = item.get("content", item)
    title = n.get("title") or item.get("title")
    link = (
        (n.get("canonicalUrl") or {}).get("url")
        or (n.get("clickThroughUrl") or {}).get("url")
        or item.get("link")
        or item.get("url")
    )
    publisher = (
        (n.get("provider") or {}).get("displayName")
        or n.get("publisher")
        or item.get("publisher")
    )
    published_at = _to_ts(n.get("pubDate") or item.get("providerPublishTime"))
    if not title or not link:
        return None
    return {"title": title, "publisher": publisher, "link": link, "published_at": published_at}


@router.get("/news")
async def get_news(symbol: str = Query(..., description="Ticker symbol")):
    entry = _cache.get(symbol)
    if entry and time.time() < entry[0]:
        return {"symbol": symbol, "news": entry[1]}

    try:
        raw = yf.Ticker(symbol).news or []
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"yfinance error: {e}")

    news = [r for item in raw[:20] if (r := _parse_item(item))]
    _cache[symbol] = (time.time() + _TTL, news)
    return {"symbol": symbol, "news": news}
