import asyncio
import contextlib
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor

import yfinance as yf
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

logger = logging.getLogger(__name__)

_POOL = ThreadPoolExecutor(max_workers=20, thread_name_prefix="ws-quotes")

# Fixed refresh interval (seconds) for real-time quotes, applied at all times.
# The hub self-throttles: a slow Yahoo fetch pushes the effective interval up,
# so this acts as a floor rather than a hard guarantee.
_REFRESH_INTERVAL = 2.0

# A single hung upstream request must not stall the whole poll cycle.
_FETCH_TIMEOUT = 5.0

# When every fetch in a cycle fails (throttling/outage), back off instead of
# re-firing into the rate limit: interval, ×2 per failed cycle, capped here.
_BACKOFF_MAX = 60.0


def _fetch_one(symbol: str) -> tuple[str, dict | None]:
    try:
        fi = yf.Ticker(symbol).fast_info
        price = fi.last_price
        prev = fi.previous_close
        if price is None or prev is None:
            return symbol, None
        change = float(price) - float(prev)
        change_pct = (change / float(prev) * 100) if prev else 0.0
        return symbol, {
            "time": int(time.time()),
            "open": round(float(fi.open or price), 4),
            "high": round(float(fi.day_high or price), 4),
            "low": round(float(fi.day_low or price), 4),
            "close": round(float(price), 4),
            "volume": int(fi.last_volume or 0),
            "change": round(change, 4),
            "change_pct": round(change_pct, 2),
        }
    except Exception:
        return symbol, None


class QuoteHub:
    """Single shared poller for all /ws/quotes clients.

    One background task polls the union of every client's subscription and
    fans results out, so total upstream load is bounded by the union size
    (not by the number of connections) and one client's slow batch cannot
    stall another's stream.
    """

    def __init__(self) -> None:
        self._subs: dict[WebSocket, set[str]] = {}
        self._task: asyncio.Task | None = None
        self._wake = asyncio.Event()

    def subscribe(self, ws: WebSocket, symbols: list[str]) -> None:
        self._subs[ws] = set(symbols)
        self._wake.set()
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())

    def unsubscribe(self, ws: WebSocket) -> None:
        self._subs.pop(ws, None)
        self._wake.set()

    async def _run(self) -> None:
        backoff = 0.0
        try:
            while self._subs:
                union = sorted(set().union(*self._subs.values()))
                if union:
                    quotes = await self._fetch(union)
                    if quotes:
                        backoff = 0.0
                        await self._send_quotes(quotes)
                    else:
                        backoff = min(max(backoff * 2, _REFRESH_INTERVAL * 2), _BACKOFF_MAX)
                        logger.warning(
                            "quote fetch failed for all %d symbols; backing off %.0fs",
                            len(union), backoff,
                        )
                        await self._send_stale(backoff)
                self._wake.clear()
                with contextlib.suppress(asyncio.TimeoutError):
                    await asyncio.wait_for(
                        self._wake.wait(), timeout=backoff or _REFRESH_INTERVAL
                    )
        finally:
            self._task = None

    async def _fetch(self, symbols: list[str]) -> dict[str, dict]:
        loop = asyncio.get_running_loop()
        try:
            pairs = await asyncio.wait_for(
                asyncio.gather(
                    *[loop.run_in_executor(_POOL, _fetch_one, sym) for sym in symbols],
                    return_exceptions=True,
                ),
                timeout=_FETCH_TIMEOUT,
            )
        except asyncio.TimeoutError:
            return {}
        return {
            sym: q
            for item in pairs
            if not isinstance(item, BaseException)
            for sym, q in [item]
            if q is not None
        }

    async def _send_quotes(self, quotes: dict[str, dict]) -> None:
        for ws, syms in list(self._subs.items()):
            data = {s: quotes[s] for s in syms if s in quotes}
            if not data:
                continue
            try:
                await ws.send_json({"type": "quotes", "data": data})
            except Exception:
                self._subs.pop(ws, None)

    async def _send_stale(self, retry_in: float) -> None:
        for ws in list(self._subs):
            try:
                await ws.send_json({"type": "stale", "retry_in": round(retry_in)})
            except Exception:
                self._subs.pop(ws, None)


_hub = QuoteHub()


@router.websocket("/ws/quotes")
async def ws_quotes(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        async for raw in websocket.iter_text():
            with contextlib.suppress(Exception):
                msg = json.loads(raw)
                if msg.get("type") == "subscribe":
                    symbols = [s.upper() for s in msg.get("symbols", []) if s]
                    _hub.subscribe(websocket, symbols)
    except WebSocketDisconnect:
        pass
    finally:
        _hub.unsubscribe(websocket)
