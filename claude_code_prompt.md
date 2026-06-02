# Claude Code Build Prompt — TradeView Clone

## Project Summary

Build a local TradingView-inspired stock chart web application. Stack: React + TypeScript frontend, Python + FastAPI backend, Yahoo Finance data via `yfinance`, indicators via `pandas-ta`, charting via `lightweight-charts`.

Full requirements: see `prd.md` in this directory.

---

## Phase 1 — Backend (FastAPI)

### Goal
Scaffold the Python backend that serves OHLCV data and computed technical indicators.

### Instructions

1. Create `backend/` directory with the following structure:
   ```
   backend/
   ├── main.py
   ├── routers/
   │   ├── __init__.py
   │   ├── ohlcv.py
   │   ├── indicators.py
   │   └── search.py
   ├── services/
   │   ├── __init__.py
   │   ├── yahoo.py
   │   └── indicators.py
   ├── data/
   │   └── symbols.json
   └── requirements.txt
   ```

2. `requirements.txt` must include:
   ```
   fastapi
   uvicorn[standard]
   yfinance
   pandas
   pandas-ta
   httpx
   ```

3. `main.py`: FastAPI app with CORS enabled for `http://localhost:5173`, include all routers under `/api` prefix.

4. `services/yahoo.py`: Wrap `yfinance.download()` to fetch OHLCV. Return a list of dicts with keys `time` (Unix timestamp, seconds), `open`, `high`, `low`, `close`, `volume`. Handle errors gracefully (invalid ticker returns empty list).

5. `routers/ohlcv.py`: `GET /api/ohlcv` with query params `symbol: str`, `period: str = "1y"`, `interval: str = "1d"`. Return `{"symbol": ..., "data": [...]}`.

6. `services/indicators.py`: Compute indicators using `pandas-ta` on a DataFrame. Implement:
   - `sma(df, period)` → list of `{time, value}`
   - `ema(df, period)` → list of `{time, value}`
   - `bbands(df, period=20, std=2)` → list of `{time, upper, middle, lower}`
   - `rsi(df, period=14)` → list of `{time, value}`
   - `macd(df, fast=12, slow=26, signal=9)` → list of `{time, macd, signal, histogram}`
   - All series must align with the OHLCV timestamps (drop NaN rows).

7. `routers/indicators.py`: `GET /api/indicators` with params `symbol`, `period`, `interval`, `indicators` (comma-separated string, e.g. `"sma_20,rsi,macd"`). Return computed data keyed by indicator name.

8. `routers/search.py`: `GET /api/search?q=...` — filter `data/symbols.json` by ticker or name prefix (case-insensitive). Return top 10 matches with `symbol`, `name`, `market` fields.

9. `data/symbols.json`: Pre-seed with at least:
   - 30 US large-cap stocks (AAPL, MSFT, GOOGL, AMZN, TSLA, META, NVDA, etc.)
   - 20 Thai SET stocks (PTT.BK, AOT.BK, CPALL.BK, SCB.BK, KBANK.BK, etc.)
   - 10 crypto pairs (BTC-USD, ETH-USD, BNB-USD, SOL-USD, etc.)

### Acceptance Criteria
- `uvicorn main:app --reload` starts without error
- `GET /api/ohlcv?symbol=AAPL&period=1y&interval=1d` returns 200 with OHLCV array
- `GET /api/indicators?symbol=AAPL&period=1y&interval=1d&indicators=sma_20,rsi,macd` returns 200 with indicator data
- `GET /api/search?q=apple` returns AAPL in results

---

## Phase 2 — Frontend Scaffold + Design System + Chart

### Goal
Create the React + TypeScript app with shadcn/ui, the full dark tech design system, and a working candlestick chart.

### Instructions

#### 2a — Project Bootstrap & Dependencies

1. Bootstrap with Vite:
   ```bash
   npm create vite@latest frontend -- --template react-ts
   cd frontend
   ```

2. Install Tailwind CSS v4:
   ```bash
   npm install tailwindcss @tailwindcss/vite
   ```

3. Install shadcn/ui (use the new CLI):
   ```bash
   npx shadcn@latest init
   ```
   When prompted:
   - Style: **Default**
   - Base color: **Slate**
   - CSS variables: **Yes**

4. Install shadcn components needed for v1:
   ```bash
   npx shadcn@latest add button badge input scroll-area separator tooltip toast command
   ```

5. Install remaining runtime deps:
   ```bash
   npm install lightweight-charts zustand axios class-variance-authority clsx tailwind-merge lucide-react
   ```

6. Install Google Fonts — add to `index.html` `<head>`:
   ```html
   <link rel="preconnect" href="https://fonts.googleapis.com">
   <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
   ```

#### 2b — Design Tokens (CSS Variables)

In `src/index.css`, after the shadcn `@layer base` block, override and extend the dark theme:

```css
@import "tailwindcss";

:root {
  color-scheme: dark;
}

.dark {
  /* Backgrounds */
  --background:     8 12 20;       /* #080C14 */
  --surface-1:      13 17 23;      /* #0D1117 */
  --surface-2:      17 24 39;      /* #111827 */
  --surface-3:      28 35 51;      /* #1C2333 */

  /* Borders */
  --border:         30 45 64;      /* #1E2D40 */
  --border-glow:    42 74 107;     /* #2A4A6B */

  /* Text */
  --foreground:     226 232 240;   /* #E2E8F0 */
  --muted-foreground: 100 116 139; /* #64748B */

  /* Accents */
  --primary:        59 130 246;    /* #3B82F6 — electric blue */
  --primary-foreground: 255 255 255;
  --accent:         6 182 212;     /* #06B6D4 — cyan */

  /* Semantic */
  --bull:           34 197 94;     /* #22C55E */
  --bear:           239 68 68;     /* #EF4444 */
  --warn:           245 158 11;    /* #F59E0B */

  /* shadcn overrides */
  --card:           var(--surface-1);
  --card-foreground: var(--foreground);
  --popover:        var(--surface-2);
  --popover-foreground: var(--foreground);
  --secondary:      var(--surface-3);
  --secondary-foreground: var(--foreground);
  --muted:          var(--surface-2);
  --ring:           var(--primary);
  --radius: 0.5rem;
}

/* Typography */
body {
  font-family: 'Inter', system-ui, sans-serif;
  background-color: rgb(8 12 20);
  color: rgb(226 232 240);
}

.font-mono, code, .price {
  font-family: 'JetBrains Mono', monospace;
}

/* Custom thin scrollbar */
::-webkit-scrollbar { width: 4px; height: 4px; }
::-webkit-scrollbar-track { background: rgb(13 17 23); }
::-webkit-scrollbar-thumb { background: rgb(30 45 64); border-radius: 2px; }
::-webkit-scrollbar-thumb:hover { background: rgb(59 130 246); }
```

Also extend `tailwind.config` (or `vite.config.ts`) to add custom colors:
```ts
theme: {
  extend: {
    colors: {
      surface: {
        1: 'rgb(var(--surface-1) / <alpha-value>)',
        2: 'rgb(var(--surface-2) / <alpha-value>)',
        3: 'rgb(var(--surface-3) / <alpha-value>)',
      },
      border: { glow: 'rgb(var(--border-glow) / <alpha-value>)' },
      bull: 'rgb(var(--bull) / <alpha-value>)',
      bear: 'rgb(var(--bear) / <alpha-value>)',
      accent: { cyan: 'rgb(var(--accent) / <alpha-value>)' },
    },
    fontFamily: {
      mono: ['JetBrains Mono', 'monospace'],
    },
    boxShadow: {
      glow: '0 0 12px rgba(59,130,246,0.25)',
      'glow-sm': '0 0 6px rgba(59,130,246,0.2)',
    },
  },
}
```

Apply `.dark` class to `<html>` in `main.tsx`:
```tsx
document.documentElement.classList.add('dark')
```

#### 2c — Component Design Specifications

When building every UI component, follow these rules:

**Panel / Card containers**
```tsx
<div className="bg-surface-1 border border-[#1E2D40] rounded-lg">
```

**Elevated dropdown / popover**
```tsx
<div className="bg-surface-2 border border-[#1E2D40] rounded-lg shadow-xl ring-1 ring-white/5">
```

**Primary Button** (override shadcn default)
```tsx
<Button className="bg-primary text-white hover:bg-blue-500 shadow-glow-sm transition-all duration-150">
```

**Ghost / Icon Button**
```tsx
<Button variant="ghost" className="border border-[#1E2D40] hover:border-[#2A4A6B] hover:bg-surface-3 transition-all duration-150">
```

**Market Badge component** (`src/components/ui/MarketBadge.tsx`):
```tsx
const marketStyles = {
  US:     'bg-blue-900/40 text-blue-300 border border-blue-700/50',
  SET:    'bg-emerald-900/40 text-emerald-300 border border-emerald-700/50',
  CRYPTO: 'bg-violet-900/40 text-violet-300 border border-violet-700/50',
}
// render as <Badge className={marketStyles[market]}>{market}</Badge>
```

**Price / Change display** (`src/components/ui/PriceChange.tsx`):
```tsx
// Positive: text-bull bg-bull/15
// Negative: text-bear bg-bear/15
// Always font-mono text-sm px-1.5 py-0.5 rounded
```

**Skeleton loader**:
```tsx
<div className="animate-pulse rounded bg-gradient-to-r from-surface-1 via-surface-3 to-surface-1 bg-[length:200%_100%] animate-shimmer" />
```
Define `animate-shimmer` keyframe in CSS: `@keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }`.

#### 2d — App Layout

`src/App.tsx` — full-viewport dark shell:
```
┌─────────────────────────────────────────────────────────────────┐
│ TOPBAR  [Logo] [SearchBar — centered, 480px]    [ThemeInfo]     │  h-12, bg-surface-1, border-b
├──────────────┬──────────────────────────────────────────────────┤
│              │ [SymbolInfo strip]                               │  h-14, bg-surface-1, border-b
│  SIDEBAR     ├──────────────────────────────────────────────────┤
│  w-56        │ [TimeframeSelector]  [IndicatorPanel toggle btn] │  h-10, px-4
│  bg-surface-1│──────────────────────────────────────────────────│
│  border-r    │                                                  │
│              │  CHART AREA                                      │  flex-1
│  [Watchlist] │  candlestick + overlays                          │
│              │  ── volume sub-pane                              │
│              │  ── RSI sub-pane (if active)                     │
│              │  ── MACD sub-pane (if active)                    │
│              │                                                  │
└──────────────┴──────────────────────────────────────────────────┘
```

#### 2e — Chart Configuration

Configure `lightweight-charts` to match the design system:
```ts
const chartOptions = {
  layout: {
    background: { color: '#080C14' },
    textColor: '#64748B',
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: 11,
  },
  grid: {
    vertLines: { color: 'rgba(30,45,64,0.6)' },
    horzLines: { color: 'rgba(30,45,64,0.6)' },
  },
  crosshair: {
    mode: CrosshairMode.Normal,
    vertLine: { color: 'rgba(59,130,246,0.6)', labelBackgroundColor: '#1C2333' },
    horzLine: { color: 'rgba(59,130,246,0.6)', labelBackgroundColor: '#1C2333' },
  },
  rightPriceScale: { borderColor: '#1E2D40' },
  timeScale: { borderColor: '#1E2D40', timeVisible: true },
}

const candlestickOptions = {
  upColor: '#22C55E',
  downColor: '#EF4444',
  borderUpColor: '#16A34A',
  borderDownColor: '#DC2626',
  wickUpColor: '#16A34A',
  wickDownColor: '#DC2626',
}
```

#### 2f — Zustand Store

Create `src/store/index.ts`:
- `activeSymbol: string` (default `"AAPL"`)
- `period: string` (default `"1y"`)
- `interval: string` (default `"1d"`)
- `watchlist: string[]` (hydrated from `localStorage`)
- `activeIndicators: Record<string, object>` (indicator name → params)
- Actions: `setSymbol`, `setPeriod`, `addToWatchlist`, `removeFromWatchlist`, `toggleIndicator`
- Persist `watchlist` to `localStorage` via Zustand `persist` middleware.

#### 2g — API Client

Create `src/api/client.ts` with Axios instance pointing to `http://localhost:8000`.

Create `src/api/market.ts`:
- `fetchOHLCV(symbol, period, interval)`
- `fetchIndicators(symbol, period, interval, indicators)`
- `searchSymbols(q)`
- `fetchQuote(symbol)` — call `/api/ohlcv` with `period=5d`, return last bar

### Acceptance Criteria
- `npm run dev` starts at `http://localhost:5173` with no TypeScript errors
- Page background is `#080C14`, sidebar is `#0D1117`
- AAPL candlestick chart renders with green/red candles on dark background
- Volume histogram visible with bull/bear color tinting
- shadcn `Button`, `Badge`, `Input` components are themed (no white backgrounds)

---

## Phase 3 — Technical Indicators

### Goal
Add indicator toggle panel with rich dark UI; render overlays and sub-pane indicators on the chart.

### Instructions

1. `src/components/IndicatorPanel/IndicatorPanel.tsx` — design as a slide-over sheet (shadcn `Sheet`) triggered by a toolbar button:
   - Header: "Indicators" title + close button
   - Sections: **Overlays** (SMA, EMA, Bollinger Bands) | **Oscillators** (RSI, MACD)
   - Each indicator row:
     ```
     [toggle switch] [indicator name] [colored dot] [period input?] [info tooltip]
     ```
   - Use shadcn `Switch` for toggle, shadcn `Input` for period fields
   - Active indicators: row background `bg-surface-3`, left border `border-l-2 border-primary`
   - Inactive: `hover:bg-surface-2 cursor-pointer`
   - Period input: `w-16 font-mono text-sm bg-surface-2 border-[--border] text-center`

2. Extend `Chart.tsx`:
   - After loading OHLCV, fetch active indicators from `/api/indicators`
   - **Overlay indicators** (SMA, EMA, BB) — `LineSeries` on main price pane
   - **Sub-pane indicators** (RSI, MACD) — stacked separate `<div>` containers below main chart, each with its own `createChart()` call, synced time scale with the main chart using `chart.timeScale().subscribeVisibleTimeRangeChange`
   - Re-fetch indicators whenever `activeIndicators` changes

3. Indicator color palette (matches dark theme):

   | Indicator | Color |
   |-----------|-------|
   | SMA 20 | `#F59E0B` amber |
   | SMA 50 | `#F97316` orange |
   | SMA 200 | `#EF4444` red |
   | EMA 12 | `#60A5FA` blue-400 |
   | EMA 26 | `#818CF8` indigo-400 |
   | BB Upper/Lower | `#A78BFA` violet, dashed |
   | BB Middle | `#7C3AED` violet-700 |
   | RSI line | `#06B6D4` cyan |
   | RSI 70 line | `#EF444460` red faint |
   | RSI 30 line | `#22C55E60` green faint |
   | MACD line | `#3B82F6` blue |
   | Signal line | `#F97316` orange |
   | Histogram+ | `#22C55E` green |
   | Histogram− | `#EF4444` red |

4. Sub-pane visual treatment:
   - RSI pane: `h-24`, label "RSI 14" top-left in `text-accent-cyan text-xs font-mono`
   - MACD pane: `h-28`, label "MACD (12,26,9)" top-left
   - Separator between panes: `border-t border-[#1E2D40]`
   - Background same as main chart: `#080C14`

### Acceptance Criteria
- Indicator panel opens as a side sheet
- Toggle SMA 20 → amber line appears on chart, dot in panel turns amber
- Toggle RSI → teal RSI sub-pane slides in below volume
- Toggle MACD → MACD sub-pane appears below RSI
- Toggle off removes the series and collapses the pane

---

## Phase 4 — Search + Watchlist

### Goal
Symbol search with autocomplete (shadcn Command palette) and a rich persistent watchlist.

### Instructions

1. `src/components/SearchBar/SearchBar.tsx` — use shadcn `Command` (cmdk):
   - Trigger: a search button in topbar opens a `CommandDialog` (full overlay)
   - Inside `CommandDialog`:
     - `CommandInput` with placeholder "Search symbol, company name…"
     - `CommandList` with groups: Recent | US Stocks | Thai SET | Crypto
     - Each `CommandItem`: `[MarketBadge] [symbol bold] [name muted] [last price mono]`
     - Item hover: `bg-surface-3`
     - Debounced 300ms on input → calls `/api/search?q=...`
   - Selecting fires `setSymbol` and closes dialog
   - Keyboard shortcut hint: `⌘K` / `Ctrl+K` shown in the topbar trigger button

2. `src/components/Watchlist/Watchlist.tsx`:
   - Header: "Watchlist" + `[+]` button (tooltip: "Add current symbol") using shadcn `Tooltip`
   - Each row layout:
     ```
     [symbol font-bold text-sm]         [price font-mono text-sm]
     [name text-xs text-muted]          [change% badge bull/bear]
     ```
   - Row: `hover:bg-surface-3 cursor-pointer px-3 py-2 transition-all duration-150`
   - Active symbol row: `bg-surface-3 border-l-2 border-primary`
   - Remove: reveal `×` icon on row hover (positioned right)
   - Separator between items: `<Separator className="bg-[#1E2D40]" />`
   - Empty state: icon + "Add symbols to watchlist" muted text

3. `src/components/SymbolInfo/SymbolInfo.tsx` — horizontal strip:
   ```
   [Symbol + MarketBadge]  [Company name muted]  |  O 182.50  H 185.20  L 181.00  C 184.30  V 45.2M  |  [+2.3% badge]
   ```
   - All price values: `font-mono text-sm`
   - Labels (O H L C V): `text-[10px] text-muted-foreground uppercase tracking-widest mr-1`
   - Separator `|`: `text-[#1E2D40]`

### Acceptance Criteria
- `Ctrl+K` opens Command palette
- Type "PTT" → PTT.BK appears with SET badge
- Select PTT.BK → chart updates, SymbolInfo refreshes
- Add to watchlist → persists after page refresh
- Active symbol row highlighted in sidebar watchlist

---

## Phase 5 — Timeframe Selector + Polish

### Goal
Timeframe selector, final layout perfection, loading states, and error handling.

### Instructions

1. `src/components/TimeframeSelector/TimeframeSelector.tsx`:
   - Pill-group button bar: `1M | 3M | 6M | 1Y | 5Y`
   - Container: `flex gap-1 p-1 bg-surface-2 rounded-lg border border-[#1E2D40]`
   - Inactive button: `px-3 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-surface-3 rounded-md transition-all duration-150`
   - Active button: `px-3 py-1 text-xs bg-primary text-white rounded-md shadow-glow-sm font-medium`
   - Updates store `period` → chart re-fetches

2. Loading skeleton for chart area:
   - While fetching: replace chart with a full-height skeleton composed of:
     - Animated shimmer bars mimicking candlestick shapes
     - `animate-pulse` horizontal lines for grid
   - Watchlist items while loading: skeleton rows `h-10 rounded bg-surface-2 animate-pulse`

3. Error handling — use shadcn `Toast` (via `useToast` hook):
   - On API failure: `toast({ title: "Failed to load data", description: err.message, variant: "destructive" })`
   - Toast styled: `bg-surface-2 border border-red-800 text-red-300`
   - `<Toaster />` rendered in `App.tsx`

4. Topbar logo area (`src/components/TopBar/TopBar.tsx`):
   - Left: monogram logo `TV` in a `12×12` box — `bg-primary rounded-lg text-white font-bold text-lg flex items-center justify-center shadow-glow`
   - App name: "TradeView" in `font-semibold tracking-wide text-foreground`
   - Right: market status badge — `MARKET OPEN` (bull green) / `MARKET CLOSED` (muted) based on current UTC time for NYSE hours

5. Final visual QA checklist — ensure:
   - No white or light backgrounds anywhere (all must be dark surfaces)
   - All number/price values in `font-mono`
   - Market badges colored correctly (US=blue, SET=emerald, Crypto=violet)
   - Focus ring on all interactive elements: `ring-2 ring-primary/50 outline-none`
   - Hover transitions all use `duration-150 ease-out`
   - Scrollbars in watchlist: thin (4px), matching the dark theme

### Acceptance Criteria
- Click `5Y` → chart shows 5 years of data, active button has blue glow
- Skeleton visible during chart load (no layout shift after data arrives)
- Toast appears on network error
- Topbar logo present, market status badge correct
- Zero white/light surface leaks — fully consistent dark theme

---

## General Coding Standards

**TypeScript**
- Strict mode — no `any` types
- All API calls wrapped with try/catch
- Zustand store is the single source of truth — no prop drilling
- Do not use `useEffect` for derived state — use Zustand selectors
- `lightweight-charts` series references stored in `useRef` — not state

**Styling**
- No inline styles — Tailwind classes only
- No hardcoded color hex values in JSX — use CSS variable tokens or Tailwind config aliases
- Use `cn()` (from `lib/utils.ts`) for conditional class merging: `cn("base-class", condition && "conditional-class")`
- shadcn components are the default for all interactive elements (Button, Input, Badge, Switch, Tooltip, Sheet, Command, Toast)
- Only reach for a raw `<div>` when no shadcn primitive fits

**Backend**
- `async def` for all route handlers
- Cache yfinance responses in-memory with a 15-minute TTL using a simple `dict + datetime` pattern
- Never expose raw exception messages to the client — return a generic error string

**Design constants** — define in `src/lib/design.ts` and import where needed:
```ts
export const CHART_COLORS = {
  background: '#080C14',
  grid: 'rgba(30,45,64,0.6)',
  crosshair: 'rgba(59,130,246,0.6)',
  bull: '#22C55E', bullWick: '#16A34A',
  bear: '#EF4444', bearWick: '#DC2626',
  volumeBull: 'rgba(34,197,94,0.4)',
  volumeBear: 'rgba(239,68,68,0.4)',
} as const

export const INDICATOR_COLORS = {
  sma20: '#F59E0B', sma50: '#F97316', sma200: '#EF4444',
  ema12: '#60A5FA', ema26: '#818CF8',
  bbUpper: '#A78BFA', bbMiddle: '#7C3AED', bbLower: '#A78BFA',
  rsi: '#06B6D4',
  macd: '#3B82F6', macdSignal: '#F97316',
  macdHistPos: '#22C55E', macdHistNeg: '#EF4444',
} as const
```

---

## How to Run

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

App available at: http://localhost:5173
