# TradeView

A local stock analysis platform inspired by TradingView. Runs entirely on your machine — no account, no subscription, no cloud dependency. Market data via Yahoo Finance (~15 min delay, free).

![TradeView screenshot](docs/screenshot.png)

---

## Features

### Chart & Indicators

- Candlestick chart with volume-weighted candle shading (brighter = higher relative volume)
- 12 timeframes: 1m · 2m · 5m · 15m · 30m · 90m · 1h · 1d · 5d · 1wk · 1mo · 3mo
- Per-symbol indicator layout — settings saved and restored automatically per symbol

**Overlays (on main chart)**
| Indicator | Details |
|---|---|
| SMA | Periods 20 / 50 / 200 |
| EMA | Periods 10 (white) / 34 (yellow) / 89 (blue) / 200 (orange) |
| Bollinger Bands | Period 20, StdDev 2 |
| VWAP | Cumulative over loaded period |
| Buy/Sell Signals | MACD(12/26/9) crossover arrows |
| Combined Signal | EMA cross + RSI momentum + MACD — fires B+ / B!! / S+ / S!! on state transitions |

**Oscillators (sub-panes)**
| Indicator | Details |
|---|---|
| RSI | Period 14, OB/OS 70/30 |
| MACD | 12/26/9, histogram color-coded |
| Stochastic | %K/%D 14/3, OB/OS 80/20 |
| StochRSI | Stochastic applied to RSI · 14/3/3 · OB/OS 80/20 |
| ADX | Trend strength + ±DI, period 14 |
| ATR | Average True Range, period 14 |

**Drawing Tools**
- Horizontal line — click to place, color picker
- Trend line — two-point click, color picker
- Fibonacci Retracement — 2-point (0% → 100%)
- Fibonacci Extension — 3-point A→B→C (61.8% → 261.8%)

**Other chart features**
- Multi-symbol comparison — overlay a second symbol as % return (independent left axis)
- Crosshair data bar — OHLCV + volume shown in header while hovering
- CSV export — downloads current OHLCV bars

---

### Watchlist

- Up to 10 symbols, drag-to-reorder
- Real-time quotes via WebSocket — 3 s during market hours, 10 s pre/after-hours, 30 s overnight
- Pre-market price, change, and session label per row
- Price alerts — set above/below threshold, fires browser notification on trigger
- Keyboard navigation with ↑ / ↓ arrows
- Live status dot (green pulse = connected, gray = reconnecting)

---

### Screener

Opens as a slide-over panel. Scans your watchlist (up to 10 symbols).

| Column | Description |
|---|---|
| Symbol | Ticker |
| Price | Last close |
| Chg % | Day change percent (sortable) |
| Chg $ | Day change dollars |
| Volume | Daily volume |
| TV Rating | TradingView consensus (STRONG_BUY → STRONG_SELL) |
| Signal | Combined EMA+RSI+MACD signal: BUY / BUY! / SELL / SELL! / NEUTRAL |

Filters: Gainers / Losers / All · TV rating tier · Volume minimum · % change range

---

### Research Panels

| Tab | What you get |
|---|---|
| Details | Valuation (P/E, P/B, EV/EBITDA…), Profitability (margins, ROE, EPS), Growth (YoY revenue/earnings), Financial Health (debt, FCF, current ratio), upcoming earnings banner |
| News | Headlines with bullish / bearish / neutral sentiment badges; USD economic calendar (High + Medium impact events, this week) |
| AI | Claude Opus analysis — BUY / SELL / HOLD recommendation, confidence level, price targets, stop loss, risk/reward, key signals, and rationale. User-triggered to control API cost. |
| Portfolio | Paper trading tracker — add positions (symbol, qty, avg cost), live P&L, day P&L, market value. Click a row to navigate to that symbol's chart. |

---

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS v3 |
| UI components | shadcn/ui (Radix primitives) |
| Charts | lightweight-charts v5 |
| State | Zustand v5 (persisted to localStorage, no database) |
| HTTP client | Axios |
| Backend | Python FastAPI, uvicorn |
| Market data | yfinance (Yahoo Finance) |
| Indicators | pandas-ta |
| TV ratings | tradingview_ta |
| AI analysis | Anthropic SDK — `claude-opus-4-8` (optional) |

---

## Quick Start

**Prerequisites:** Node.js 20+, Python 3.12+

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 7000
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local   # or create manually (see below)
npm run dev
```

Open **http://localhost:7071** (port steps up from 7070 if busy).

### 3. Environment

Create `frontend/.env.local`:

```
VITE_API_URL=http://localhost:7000
```

---

## AI Analysis (optional)

The AI tab requires an Anthropic API key. A Claude Pro subscription does **not** include API access — get a key from [console.anthropic.com](https://console.anthropic.com) (new accounts receive $5 free credit).

```bash
ANTHROPIC_API_KEY=sk-ant-... uvicorn main:app --reload --port 7000
```

Without the key, all other features work normally. The AI tab will show an error if the key is absent.

---

## Ports & Configuration

| Setting | Value | Notes |
|---|---|---|
| Backend port | **7000** | Fixed |
| Frontend port | **7070–7073** | `strictPort: false`; usually lands on 7071 |
| `VITE_API_URL` | `http://localhost:7000` | Set in `frontend/.env.local` |
| Watchlist cap | 10 symbols | Enforced in store |
| Universe | 201 US stocks | `backend/data/symbols.json` |
| Data delay | ~15 minutes | Yahoo Finance free tier |

---

## API Reference

All HTTP endpoints are prefixed `/api`. The WebSocket lives at `/ws/quotes`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/ohlcv` | OHLCV bars — `?symbol=AAPL&period=1y&interval=1d` |
| GET | `/api/quote` | Latest quote with day change |
| GET | `/api/indicators` | Technical indicators — `?indicators=ema_12,rsi,macd,signal_combined` |
| GET | `/api/signal-scan` | Combined EMA+RSI+MACD signal for multiple symbols |
| GET | `/api/screener` | Bulk quote scan — `?symbols=AAPL,MSFT,...` |
| GET | `/api/tv-ratings` | TradingView consensus ratings (async, 15-min cache) |
| GET | `/api/fundamentals` | Company fundamentals (1-hr cache) |
| GET | `/api/news` | News headlines + sentiment (5-min cache) |
| GET | `/api/earnings` | Upcoming earnings date + estimates (1-hr cache) |
| GET | `/api/premarket` | Pre-market price and change (60-s cache) |
| GET | `/api/ai-analysis` | Claude Opus analysis — requires `ANTHROPIC_API_KEY` |
| GET | `/api/calendar` | USD economic calendar, High + Medium events (6-hr cache) |
| GET | `/api/intervals` | Available timeframes with valid periods |
| GET | `/api/search` | Symbol search — `?q=apple` |
| GET | `/health` | Health check + version |
| WS | `/ws/quotes` | Real-time quote stream — send `{"type":"subscribe","symbols":["AAPL"]}` |

---

## Combined Signal Algorithm

The **Combined Signal** indicator (`signal_combined`) scores three independent conditions on each bar:

| Condition | Bullish | Bearish |
|---|---|---|
| EMA trend | EMA(12) > EMA(26) | EMA(12) < EMA(26) |
| RSI momentum | 50 < RSI(14) < 70 | RSI < 50 or RSI > 70 |
| MACD | MACD line > signal line | MACD line < signal line |

A **BUY** marker fires when ≥ 2 bullish conditions align and the prior state was not BUY. A **SELL** marker fires on the equivalent bearish transition. This state-machine approach keeps markers sparse — one arrow per regime change, not per bar.

**Marker labels:**
- `B+` — 2 of 3 conditions bullish
- `B!!` — all 3 conditions bullish
- `S+` — 2 of 3 conditions bearish
- `S!!` — all 3 conditions bearish

---

## Version

**v1.4.0** — Backend + Frontend
