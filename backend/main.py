from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import ohlcv, indicators, search, config, fundamentals, news, earnings, screener, premarket, ai_analysis, calendar, ws_quotes, signal, sr_analysis

API_VERSION = "1.5.0"

app = FastAPI(title="TradeView API", version=API_VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:7070",
        "http://localhost:7071",
        "http://localhost:7072",
        "http://localhost:7073",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ohlcv.router, prefix="/api")
app.include_router(indicators.router, prefix="/api")
app.include_router(search.router, prefix="/api")
app.include_router(config.router, prefix="/api")
app.include_router(fundamentals.router, prefix="/api")
app.include_router(news.router, prefix="/api")
app.include_router(earnings.router, prefix="/api")
app.include_router(screener.router, prefix="/api")
app.include_router(premarket.router, prefix="/api")
app.include_router(ai_analysis.router, prefix="/api")
app.include_router(calendar.router, prefix="/api")
app.include_router(signal.router, prefix="/api")
app.include_router(sr_analysis.router, prefix="/api")
app.include_router(ws_quotes.router)


@app.get("/health")
async def health():
    return {"status": "ok", "version": API_VERSION}
