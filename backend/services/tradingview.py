import asyncio
import time

from tradingview_ta import TA_Handler, Interval

from services.cache import TTLCache, MISS

# Cached rating may legitimately be None (failed fetch, shorter TTL) — use MISS.
_rating_cache = TTLCache(max_entries=512)
# successful exchange per symbol
_exchange_cache: dict[str, str] = {}
# when to stop retrying after a 429
_rate_limited_until: float = 0

_TTL = 900          # 15 minutes for successful results
_FAIL_TTL = 120     # 2 minutes for failures (retry sooner than 429 backoff)
_BACKOFF = 300      # 5 minutes backoff after a 429
_EXCHANGES = ["NASDAQ", "NYSE"]
_SEMAPHORE: asyncio.Semaphore | None = None


def _get_semaphore() -> asyncio.Semaphore:
    global _SEMAPHORE
    if _SEMAPHORE is None:
        _SEMAPHORE = asyncio.Semaphore(3)
    return _SEMAPHORE


def _fetch_sync(symbol: str) -> dict | None:
    global _rate_limited_until
    if time.time() < _rate_limited_until:
        return None

    exchanges = [_exchange_cache[symbol]] if symbol in _exchange_cache else _EXCHANGES
    for ex in exchanges:
        try:
            h = TA_Handler(
                symbol=symbol,
                screener="america",
                exchange=ex,
                interval=Interval.INTERVAL_1_DAY,
            )
            s = h.get_analysis().summary
            _exchange_cache[symbol] = ex
            return {
                "rating": s["RECOMMENDATION"],
                "buy": s["BUY"],
                "sell": s["SELL"],
                "neutral": s["NEUTRAL"],
            }
        except Exception as e:
            if "429" in str(e):
                _rate_limited_until = time.time() + _BACKOFF
                return None
            continue
    return None


async def _fetch_one(symbol: str) -> tuple[str, dict | None]:
    cached = _rating_cache.get(symbol, MISS)
    if cached is not MISS:
        return symbol, cached

    async with _get_semaphore():
        result = await asyncio.to_thread(_fetch_sync, symbol)

    ttl = _TTL if result is not None else _FAIL_TTL
    _rating_cache.set(symbol, result, ttl)
    return symbol, result


async def fetch_tv_ratings(symbols: list[str]) -> dict[str, dict]:
    pairs = await asyncio.gather(*[_fetch_one(s) for s in symbols])
    return {sym: r for sym, r in pairs if r is not None}


def is_rate_limited() -> bool:
    return time.time() < _rate_limited_until
