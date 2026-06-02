import json
from pathlib import Path
from fastapi import APIRouter, Query

router = APIRouter()

_SYMBOLS_PATH = Path(__file__).parent.parent / "data" / "symbols.json"

def _load_symbols() -> list[dict]:
    with open(_SYMBOLS_PATH) as f:
        return json.load(f)

_SYMBOLS = _load_symbols()


@router.get("/search")
async def search_symbols(q: str = Query("", description="Search query")):
    if not q:
        return {"results": []}

    q_lower = q.lower()
    matches = [
        s for s in _SYMBOLS
        if q_lower in s["symbol"].lower() or q_lower in s["name"].lower()
    ]
    return {"results": matches[:10]}
