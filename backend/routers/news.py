import re
import datetime
from fastapi import APIRouter, Query, HTTPException
import yfinance as yf

from services.cache import TTLCache, MISS

router = APIRouter()

_cache = TTLCache(max_entries=512)
_TTL = 300  # 5 minutes

_BULLISH = {
    'upgrade', 'upgraded', 'upgrades', 'raise', 'raised', 'raises',
    'beat', 'beats', 'exceed', 'exceeds', 'exceeded',
    'outperform', 'outperformed', 'outperforms', 'overweight',
    'buy', 'rally', 'rallies', 'surge', 'surged', 'surges', 'surging',
    'jump', 'jumped', 'jumps', 'gain', 'gained', 'gains', 'growth',
    'soar', 'soars', 'soared', 'climb', 'climbs', 'climbed',
    'boost', 'boosted', 'boosts', 'win', 'wins', 'won', 'tops',
    'record', 'bullish', 'approval', 'approved', 'profit', 'profits',
    'positive', 'milestone', 'breakthrough', 'demand', 'expansion',
}

_BEARISH = {
    'downgrade', 'downgraded', 'downgrades', 'cut', 'cuts',
    'miss', 'misses', 'missed', 'fall', 'falls', 'fell',
    'drop', 'drops', 'dropped', 'plunge', 'plunges', 'plunged',
    'sell', 'decline', 'declines', 'declined', 'declining',
    'warn', 'warns', 'warning', 'layoff', 'layoffs',
    'recall', 'recalls', 'lawsuit', 'sue', 'sues', 'sued',
    'fine', 'fined', 'investigation', 'probe', 'loss', 'losses',
    'bearish', 'underperform', 'underperforms', 'underweight',
    'concern', 'concerns', 'disappoint', 'disappoints', 'disappointing',
    'struggle', 'struggles', 'weak', 'weakness', 'slowdown',
    'delay', 'delayed', 'halt', 'halts', 'halted', 'suspend', 'suspended',
    'ban', 'banned', 'charge', 'charges', 'charged', 'crisis',
    'crash', 'crashed', 'sink', 'sinks', 'sank',
    'tumble', 'tumbles', 'tumbled', 'slide', 'slides', 'slid',
}


def _classify_sentiment(title: str) -> str:
    words = set(re.findall(r'[a-z]+', title.lower()))
    bull = len(words & _BULLISH)
    bear = len(words & _BEARISH)
    if bull > bear:
        return 'bullish'
    if bear > bull:
        return 'bearish'
    return 'neutral'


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
    return {"title": title, "publisher": publisher, "link": link, "published_at": published_at, "sentiment": _classify_sentiment(title)}


@router.get("/news")
def get_news(symbol: str = Query(..., description="Ticker symbol")):
    cached = _cache.get(symbol, MISS)
    if cached is not MISS:
        return {"symbol": symbol, "news": cached}

    try:
        raw = yf.Ticker(symbol).news or []
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"yfinance error: {e}")

    news = [r for item in raw[:20] if (r := _parse_item(item))]
    _cache.set(symbol, news, _TTL)
    return {"symbol": symbol, "news": news}
