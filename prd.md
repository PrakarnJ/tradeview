# Product Requirements Document — TradeView Clone

## Overview

A local-run web application for stock chart analysis, inspired by TradingView. Users can search stocks across US, Thai (SET), and crypto markets, view interactive candlestick charts, apply technical indicators, and maintain a watchlist persisted in browser local storage.

---

## Goals

- Fast, interactive charting experience for multi-market instruments
- Flexible indicator panel: add/remove indicators without page reload
- Zero cost to run: all data from free public APIs
- No auth complexity: watchlist lives in local storage

---

## Architecture

```
┌─────────────────────────────────┐
│  React + TypeScript (Frontend)  │
│  - Chart: lightweight-charts    │
│  - UI: shadcn/ui + Tailwind CSS │
│  - State: Zustand               │
│  - HTTP: Axios                  │
└────────────┬────────────────────┘
             │ REST API
┌────────────▼────────────────────┐
│  Python + FastAPI (Backend)     │
│  - yfinance (Yahoo Finance)     │
│  - pandas-ta (indicators)       │
│  - CORS enabled for localhost   │
└─────────────────────────────────┘
```

---

## Design System

### Philosophy
**Rich · Technology · Dark** — a terminal-meets-Bloomberg aesthetic. Every surface should feel like it belongs in a quantitative trading desk: deep dark backgrounds, precise data typography, electric accent glows, and zero visual clutter.

### Color Palette

| Token | Hex | Usage |
|-------|-----|-------|
| `--background` | `#080C14` | Page root background |
| `--surface-1` | `#0D1117` | Sidebar, panel cards |
| `--surface-2` | `#111827` | Elevated cards, dropdowns |
| `--surface-3` | `#1C2333` | Hover states, active rows |
| `--border` | `#1E2D40` | Subtle dividers |
| `--border-glow` | `#2A4A6B` | Focus ring, active borders |
| `--text-primary` | `#E2E8F0` | Main readable text |
| `--text-secondary` | `#64748B` | Labels, metadata |
| `--text-muted` | `#334155` | Disabled, placeholder |
| `--accent-blue` | `#3B82F6` | Primary accent, CTA |
| `--accent-cyan` | `#06B6D4` | Secondary accent, links |
| `--accent-glow` | `rgba(59,130,246,0.15)` | Blue glow / halo |
| `--bull` | `#22C55E` | Price up, positive % |
| `--bear` | `#EF4444` | Price down, negative % |
| `--bull-dim` | `rgba(34,197,94,0.15)` | Bull background tint |
| `--bear-dim` | `rgba(239,68,68,0.15)` | Bear background tint |
| `--warn` | `#F59E0B` | Warnings, neutral alerts |

### Typography

| Use | Font | Weight | Class |
|-----|------|--------|-------|
| UI labels, nav | Inter / system-ui | 400–500 | `font-sans` |
| Prices, OHLCV values | JetBrains Mono | 500 | `font-mono` |
| Symbol ticker | Inter | 700 | `font-bold tracking-wide` |
| Indicator values | JetBrains Mono | 400 | `font-mono text-sm` |

### Surface & Depth Rules
- **Level 0** (page): `#080C14` — no border
- **Level 1** (sidebar/panels): `#0D1117` + `border border-[--border]` — subtle 1px border
- **Level 2** (cards/dropdowns): `#111827` + `ring-1 ring-[--border]` — slight elevation
- **Focus / Active**: `ring-2 ring-[--accent-blue]/50` — electric blue glow ring
- **Hover**: `bg-[--surface-3]` transition — no sudden jumps

### Component Design Rules

**Buttons**
- Primary: `bg-[--accent-blue] text-white hover:bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.3)]`
- Ghost: `bg-transparent border border-[--border] hover:border-[--border-glow] hover:bg-[--surface-3]`
- Destructive: `bg-[--bear-dim] text-red-400 border border-red-800`

**Badges / Market Tags**
- US: `bg-blue-900/40 text-blue-300 border border-blue-700/50`
- SET: `bg-emerald-900/40 text-emerald-300 border border-emerald-700/50`
- Crypto: `bg-violet-900/40 text-violet-300 border border-violet-700/50`

**Price Display**
- Always monospace (`font-mono`)
- Bull: `text-[--bull]`; Bear: `text-[--bear]`; Neutral: `text-[--text-primary]`
- Positive badge: `bg-[--bull-dim] text-[--bull] px-1.5 py-0.5 rounded text-xs font-mono`

**Scrollbars**
- Custom thin scrollbar: 4px, `#1E2D40` track, `#3B82F6` thumb on hover

**Chart Colors (lightweight-charts)**
- Background: `#080C14`
- Grid lines: `rgba(30,45,64,0.6)`
- Crosshair: `rgba(59,130,246,0.6)`
- Up candle: `#22C55E` fill, `#16A34A` wick
- Down candle: `#EF4444` fill, `#DC2626` wick
- Volume up: `rgba(34,197,94,0.4)`; Volume down: `rgba(239,68,68,0.4)`

### Micro-interactions
- All hover/focus transitions: `transition-all duration-150 ease-out`
- Loading skeleton: animated `bg-gradient-to-r from-[--surface-2] via-[--surface-3] to-[--surface-2]`
- Toast notifications: slide in from bottom-right, 4s auto-dismiss

---

## Supported Markets

| Market | Source | Ticker Format | Example |
|--------|--------|---------------|---------|
| US Stocks (NYSE/NASDAQ) | Yahoo Finance | `AAPL`, `TSLA` | Apple, Tesla |
| Thai Stocks (SET) | Yahoo Finance | `PTT.BK`, `AOT.BK` | PTT, AOT |
| Crypto | Yahoo Finance | `BTC-USD`, `ETH-USD` | Bitcoin, Ethereum |

Data is historical + ~15 min delayed (Yahoo Finance free tier).

---

## Features

### 1. Symbol Search
- Search bar with autocomplete (pre-seeded symbol list for US, SET, crypto)
- Displays company name + market badge
- Loads chart on selection

### 2. Candlestick Chart
- OHLCV candlestick chart via `lightweight-charts` (TradingView OSS library)
- Timeframes: 1D, 1W, 1M, 3M, 6M, 1Y, 5Y
- Volume histogram sub-pane
- Crosshair with OHLCV tooltip
- Responsive / full-width

### 3. Technical Indicators
All computed server-side via `pandas-ta`:

| Indicator | Type | Parameters |
|-----------|------|-----------|
| SMA | Overlay | Period: 20, 50, 200 (configurable) |
| EMA | Overlay | Period: 12, 26 (configurable) |
| Bollinger Bands | Overlay | Period: 20, StdDev: 2 |
| RSI | Sub-pane | Period: 14 |
| MACD | Sub-pane | Fast: 12, Slow: 26, Signal: 9 |

- Indicators can be toggled on/off individually
- Parameters editable via settings panel
- Multiple indicators can be active simultaneously

### 4. Watchlist
- Add/remove symbols to watchlist
- Persisted in `localStorage`
- Clicking a watchlist item loads the chart
- Shows last price + daily % change

### 5. Symbol Info Bar
- Shows: symbol, company name, last price, open, high, low, close, volume, daily change %

---

## API Endpoints (FastAPI)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/ohlcv` | OHLCV bars for symbol + timeframe |
| `GET` | `/api/indicators` | Computed indicator data for symbol |
| `GET` | `/api/search` | Symbol search (static list filter) |
| `GET` | `/api/quote` | Latest quote for a symbol |

### `/api/ohlcv` params
- `symbol` (str): e.g. `AAPL`, `BTC-USD`, `PTT.BK`
- `period` (str): `1mo`, `3mo`, `6mo`, `1y`, `5y`
- `interval` (str): `1d`, `1wk`

### `/api/indicators` params
- `symbol`, `period`, `interval` (same as above)
- `indicators` (list): e.g. `["sma_20", "ema_50", "rsi", "macd", "bbands"]`

---

## Non-Functional Requirements

- **Performance**: Chart renders within 1 second on localhost
- **Responsiveness**: Works on 1280px+ screen widths
- **No auth**: No login, no server-side session
- **No database**: All persistence via localStorage
- **Dev only**: Not hardened for production deployment

---

## Out of Scope (v1)

- Real-time streaming / WebSocket prices
- Drawing tools (trendlines, Fibonacci)
- Alerts / notifications
- Order placement / paper trading
- Multi-chart layouts
- User authentication
- Mobile layout

---

## Directory Structure

```
tradeview/
├── backend/
│   ├── main.py              # FastAPI app
│   ├── routers/
│   │   ├── ohlcv.py
│   │   ├── indicators.py
│   │   └── search.py
│   ├── services/
│   │   ├── yahoo.py         # yfinance wrapper
│   │   └── indicators.py    # pandas-ta computations
│   ├── data/
│   │   └── symbols.json     # pre-seeded symbol list
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── Chart/
    │   │   ├── Watchlist/
    │   │   ├── SearchBar/
    │   │   ├── IndicatorPanel/
    │   │   └── SymbolInfo/
    │   ├── store/           # Zustand store
    │   ├── api/             # Axios API client
    │   └── App.tsx
    ├── package.json
    └── vite.config.ts
```

---

## Milestones

| Phase | Deliverable |
|-------|-------------|
| 1 | FastAPI backend with OHLCV + indicator endpoints |
| 2 | React app scaffold + chart rendering (candlesticks + volume) |
| 3 | Indicator toggles (SMA, EMA, BB, RSI, MACD) |
| 4 | Symbol search + watchlist (localStorage) |
| 5 | Polish: info bar, timeframe selector, responsive layout |
