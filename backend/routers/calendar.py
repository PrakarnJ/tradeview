import time
import requests
from datetime import datetime
from fastapi import APIRouter

router = APIRouter()

_cache: dict = {"data": None, "ts": 0.0}
_TTL = 6 * 3600  # 6 hours — feed is weekly so stale data is fine
_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"


def _load() -> list[dict]:
    now = time.time()
    if _cache["data"] is not None and now - _cache["ts"] < _TTL:
        return _cache["data"]

    try:
        resp = requests.get(_URL, timeout=10, headers={"User-Agent": "TradeView/1.0"})
        resp.raise_for_status()
        raw = resp.json()
    except Exception:
        return _cache["data"] or []

    events = []
    for e in raw:
        if e.get("country") != "USD":
            continue
        if e.get("impact") not in ("High", "Medium"):
            continue
        try:
            dt = datetime.fromisoformat(e["date"])
            date = dt.strftime("%Y-%m-%d")
            time_str = dt.strftime("%H:%M")
        except Exception:
            date = ""
            time_str = ""
        events.append({
            "title": e.get("title", ""),
            "date": date,
            "time": time_str,
            "impact": e.get("impact", ""),
            "forecast": e.get("forecast", ""),
            "previous": e.get("previous", ""),
        })

    _cache["data"] = events
    _cache["ts"] = now
    return events


@router.get("/calendar")
def get_calendar():
    return _load()
