import json
import time
from datetime import datetime

import anthropic
from fastapi import APIRouter, HTTPException, Query

from services.indicators import compute_bbands, compute_macd, compute_rsi, compute_sma
from services.yahoo import fetch_ohlcv

router = APIRouter()

_client: anthropic.Anthropic | None = None
_cache: dict[str, tuple[float, dict]] = {}
_TTL = 300  # 5-minute cache


def _get_client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        _client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from env
    return _client


_SYSTEM = """You are an expert stock market technical analyst. Analyze the provided market data and give a concise trading recommendation.

Respond with ONLY a valid JSON object in this exact format — no markdown fences, no prose before or after:
{
  "recommendation": "BUY" | "SELL" | "HOLD",
  "confidence": "HIGH" | "MEDIUM" | "LOW",
  "buy_target": <number or null>,
  "sell_target": <number>,
  "stop_loss": <number>,
  "risk_reward": <number or null>,
  "signals": ["signal 1", "signal 2", "signal 3"],
  "rationale": "2-3 sentence explanation of the key drivers."
}

Field rules:
- buy_target: suggested entry price for BUY recommendation, null for SELL/HOLD
- sell_target: take-profit target for BUY, or short entry/exit target for SELL
- stop_loss: price level to exit if the trade moves against you
- risk_reward: potential gain divided by potential loss (null if HOLD)
- signals: exactly 3-5 key technical signals (momentum, trend, volume, pattern)
- rationale: concise explanation referencing specific indicator values
- Base analysis strictly on the provided data"""


def _fmt_bars(bars: list[dict], n: int = 30) -> str:
    recent = bars[-n:] if len(bars) > n else bars
    lines = ["Date,Open,High,Low,Close,Volume"]
    for b in recent:
        date = datetime.fromtimestamp(b["time"]).strftime("%Y-%m-%d")
        lines.append(
            f"{date},{b['open']:.2f},{b['high']:.2f},{b['low']:.2f},{b['close']:.2f},{b['volume']}"
        )
    return "\n".join(lines)


@router.get("/ai-analysis")
def get_ai_analysis(
    symbol: str = Query(..., description="Ticker symbol"),
    period: str = Query("1y"),
    interval: str = Query("1d"),
):
    key = f"{symbol.upper()}:{period}:{interval}"
    entry = _cache.get(key)
    if entry and time.time() < entry[0]:
        return entry[1]

    bars = fetch_ohlcv(symbol.upper(), period, interval)
    if not bars:
        raise HTTPException(status_code=404, detail=f"No data for {symbol}")

    cur = bars[-1]
    prev = bars[-2] if len(bars) >= 2 else bars[-1]
    change_pct = (cur["close"] - prev["close"]) / prev["close"] * 100 if prev["close"] else 0

    rsi_data = compute_rsi(bars, 14)
    rsi = rsi_data[-1]["value"] if rsi_data else None

    sma20_data = compute_sma(bars, 20)
    sma50_data = compute_sma(bars, 50)
    sma20 = sma20_data[-1]["value"] if sma20_data else None
    sma50 = sma50_data[-1]["value"] if sma50_data else None

    bb_data = compute_bbands(bars, 20)
    bb = bb_data[-1] if bb_data else None
    bb_pct = (
        (cur["close"] - bb["lower"]) / (bb["upper"] - bb["lower"]) * 100
        if bb and (bb["upper"] - bb["lower"]) > 0
        else None
    )

    macd_data = compute_macd(bars, 12, 26, 9)
    macd = macd_data[-1] if macd_data else None

    prompt = f"""Analyze {symbol.upper()} and provide a trading recommendation.

CURRENT PRICE:
- Symbol: {symbol.upper()}
- Close: ${cur['close']:.2f}  Previous: ${prev['close']:.2f}  Change: {change_pct:+.2f}%
- High: ${cur['high']:.2f}  Low: ${cur['low']:.2f}  Volume: {cur['volume']:,}

TECHNICAL INDICATORS:
- RSI(14): {f"{rsi:.1f}" if rsi is not None else "N/A"}
- SMA(20): {f"${sma20:.2f} ({((cur['close']/sma20-1)*100):+.1f}% vs price)" if sma20 else "N/A"}
- SMA(50): {f"${sma50:.2f} ({((cur['close']/sma50-1)*100):+.1f}% vs price)" if sma50 else "N/A"}"""

    if bb:
        prompt += f"""
- BB Upper/Mid/Lower: ${bb['upper']:.2f} / ${bb['middle']:.2f} / ${bb['lower']:.2f}
- BB %B: {f"{bb_pct:.0f}%" if bb_pct is not None else "N/A"} (0=lower, 100=upper band)"""

    if macd:
        prompt += f"""
- MACD: {macd['macd']:+.4f}  Signal: {macd['signal']:+.4f}  Histogram: {macd['histogram']:+.4f}"""

    prompt += f"""

RECENT OHLCV (last 30 bars):
{_fmt_bars(bars, 30)}

Respond with the JSON recommendation only."""

    try:
        client = _get_client()
        response = client.messages.create(
            model="claude-opus-4-8",
            max_tokens=1024,
            thinking={"type": "adaptive"},
            output_config={"effort": "high"},
            system=_SYSTEM,
            messages=[{"role": "user", "content": prompt}],
        )

        text = next((b.text for b in response.content if b.type == "text"), "")
        analysis = json.loads(text.strip())

        result = {
            "symbol": symbol.upper(),
            "current_price": cur["close"],
            "analysis": analysis,
            "generated_at": int(time.time()),
        }
        _cache[key] = (time.time() + _TTL, result)
        return result

    except json.JSONDecodeError as e:
        raise HTTPException(status_code=502, detail=f"AI returned invalid JSON: {e}")
    except anthropic.AuthenticationError:
        raise HTTPException(status_code=401, detail="Invalid ANTHROPIC_API_KEY")
    except anthropic.APIError as e:
        raise HTTPException(status_code=502, detail=f"AI service error: {e}")
