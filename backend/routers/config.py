from fastapi import APIRouter
from services.intervals import INTERVAL_CONFIG

router = APIRouter()


@router.get("/intervals")
async def get_intervals():
    return {"intervals": INTERVAL_CONFIG}
