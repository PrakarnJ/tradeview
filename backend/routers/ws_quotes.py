import asyncio
import contextlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from zoneinfo import ZoneInfo

import yfinance as yf
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

_ET = ZoneInfo("America/New_York")
_POOL = ThreadPoolExecutor(max_workers=20, thread_name_prefix="ws-quotes")


def _market_interval() -> float:
    now = datetime.now(_ET)
    if now.weekday() >= 5:
        return 30.0
    h = now.hour + now.minute / 60.0
    if 9.5 <= h < 16.0:
        return 3.0
    if 4.0 <= h < 20.0:
        return 10.0
    return 30.0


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


async def _fetch_all(symbols: list[str]) -> dict[str, dict]:
    loop = asyncio.get_running_loop()
    pairs = await asyncio.gather(
        *[loop.run_in_executor(_POOL, _fetch_one, sym) for sym in symbols],
        return_exceptions=True,
    )
    return {
        sym: q
        for item in pairs
        if not isinstance(item, Exception)
        for sym, q in [item]
        if q is not None
    }


@router.websocket("/ws/quotes")
async def ws_quotes(websocket: WebSocket) -> None:
    await websocket.accept()

    symbols: list[str] = []
    updated = asyncio.Event()

    async def reader() -> None:
        nonlocal symbols
        async for raw in websocket.iter_text():
            with contextlib.suppress(Exception):
                msg = json.loads(raw)
                if msg.get("type") == "subscribe":
                    symbols = [s.upper() for s in msg.get("symbols", []) if s]
                    updated.set()

    async def writer() -> None:
        while True:
            # Block until first symbol list arrives, then fetch immediately
            interval = _market_interval()
            try:
                await asyncio.wait_for(updated.wait(), timeout=interval)
                updated.clear()
            except asyncio.TimeoutError:
                pass

            syms = list(symbols)
            if syms:
                quotes = await _fetch_all(syms)
                if quotes:
                    await websocket.send_json({"type": "quotes", "data": quotes})

    reader_task = asyncio.create_task(reader())
    writer_task = asyncio.create_task(writer())
    try:
        await asyncio.wait(
            [reader_task, writer_task],
            return_when=asyncio.FIRST_COMPLETED,
        )
    except WebSocketDisconnect:
        pass
    finally:
        for task in (reader_task, writer_task):
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await task
