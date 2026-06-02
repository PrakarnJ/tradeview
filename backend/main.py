from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import ohlcv, indicators, search, config, fundamentals

app = FastAPI(title="TradeView API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ohlcv.router, prefix="/api")
app.include_router(indicators.router, prefix="/api")
app.include_router(search.router, prefix="/api")
app.include_router(config.router, prefix="/api")
app.include_router(fundamentals.router, prefix="/api")


@app.get("/health")
async def health():
    return {"status": "ok"}
