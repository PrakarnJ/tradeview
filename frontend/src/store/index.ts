import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { IntervalMeta, OHLCVBar, SRAnalysisResponse } from '@/api/market'

export interface IndicatorParams {
  period?: number
  fast?: number
  slow?: number
  signal?: number
  std?: number
}

export interface Alert {
  id: string
  symbol: string
  price: number
  direction: 'above' | 'below'
  triggered: boolean
}

export interface Position {
  id: string
  symbol: string
  qty: number
  avgCost: number
  date: string   // YYYY-MM-DD
}

export interface SymbolFib {
  retracementEnabled: boolean
  retracementPoints: [number, number] | null
  extensionEnabled: boolean
  extensionPoints: [number, number, number] | null
}

export interface Drawing {
  id: string
  type: 'hline' | 'trendline'
  color: string
  price?: number                           // hline
  p1?: { time: number; price: number }     // trendline anchor 1
  p2?: { time: number; price: number }     // trendline anchor 2
}

interface AppState {
  activeSymbol: string
  period: string
  interval: string
  watchlist: string[]
  alerts: Alert[]
  positions: Position[]
  symbolDrawings: Record<string, Drawing[]>   // per-symbol persistent drawings
  drawingTool: 'hline' | 'trendline' | null
  drawingPendingPoint: { time: number; price: number } | null
  hlineColor: string
  trendlineColor: string
  activeIndicators: Record<string, IndicatorParams>
  indicatorColors: Record<string, string>
  symbolLayouts: Record<string, Record<string, IndicatorParams>>   // per-symbol saved indicators
  symbolFibonacci: Record<string, SymbolFib>                       // per-symbol saved fibonacci
  intervalConfig: Record<string, IntervalMeta> | null

  crosshairBar: OHLCVBar | null
  setCrosshairBar: (bar: OHLCVBar | null) => void

  srLevels: SRAnalysisResponse | null
  setSRLevels: (data: SRAnalysisResponse | null) => void

  // Fibonacci — retracement (2-point) and extension (3-point) are independent
  fibRetracementEnabled: boolean
  fibRetracementPoints: [number, number] | null          // [P1, P2]
  fibExtensionEnabled: boolean
  fibExtensionPoints: [number, number, number] | null    // [A, B, C]
  fibDrawingTool: 'retracement' | 'extension' | null
  fibPendingPoints: number[]                             // clicks so far in active draw

  setSymbol: (symbol: string) => void
  setInterval: (interval: string) => void
  setPeriod: (period: string) => void
  addToWatchlist: (symbol: string) => void
  removeFromWatchlist: (symbol: string) => void
  toggleIndicator: (name: string, params?: IndicatorParams) => void
  setIndicatorColor: (id: string, color: string) => void
  setIntervalConfig: (config: Record<string, IntervalMeta>) => void
  addAlert: (symbol: string, price: number, direction: 'above' | 'below') => void
  removeAlert: (id: string) => void
  markAlertTriggered: (id: string) => void
  reorderWatchlist: (symbols: string[]) => void
  addPosition: (symbol: string, qty: number, avgCost: number, date: string) => void
  removePosition: (id: string) => void
  addDrawing: (drawing: Drawing) => void
  removeDrawing: (id: string) => void
  clearDrawings: () => void
  setDrawingTool: (tool: 'hline' | 'trendline' | null) => void
  setDrawingPendingPoint: (pt: { time: number; price: number } | null) => void
  setHlineColor: (color: string) => void
  setTrendlineColor: (color: string) => void

  toggleFibRetracement: () => void
  toggleFibExtension: () => void
  startFibDraw: (tool: 'retracement' | 'extension') => void
  addFibClick: (price: number) => void
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      activeSymbol: 'AAPL',
      period: '1y',
      interval: '1d',
      watchlist: ["GC=F", "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "AVGO", "JPM", "V"],
      alerts: [],
      positions: [],
      symbolDrawings: {},
      drawingTool: null,
      drawingPendingPoint: null,
      hlineColor: '#F6C244',
      trendlineColor: '#06B6D4',
      activeIndicators: { ema_10: {}, ema_34: {}, ema_89: {}, ema_200: {}, macd: {}, stochrsi: {} },
      indicatorColors: {
        ema_10: '#F1F5F9', ema_34: '#EAB308', ema_89: '#60A5FA', ema_200: '#F97316',
        stochrsi: '#A78BFA',
      },
      symbolLayouts: {},
      symbolFibonacci: {},
      intervalConfig: null,

      crosshairBar: null,
      setCrosshairBar: (bar) => set({ crosshairBar: bar }),

      srLevels: null,
      setSRLevels: (data) => set({ srLevels: data }),

      fibRetracementEnabled: false,
      fibRetracementPoints: null,
      fibExtensionEnabled: false,
      fibExtensionPoints: null,
      fibDrawingTool: null,
      fibPendingPoints: [],

      setSymbol: (symbol) => {
        const {
          activeSymbol, activeIndicators, symbolLayouts,
          fibRetracementEnabled, fibRetracementPoints,
          fibExtensionEnabled, fibExtensionPoints,
          symbolFibonacci,
        } = get()
        if (symbol === activeSymbol) return
        const restoredFib = symbolFibonacci[symbol] ?? {
          retracementEnabled: false,
          retracementPoints: null,
          extensionEnabled: false,
          extensionPoints: null,
        }
        set({
          activeSymbol: symbol,
          symbolLayouts: { ...symbolLayouts, [activeSymbol]: activeIndicators },
          activeIndicators: symbolLayouts[symbol] ?? {},
          symbolFibonacci: {
            ...symbolFibonacci,
            [activeSymbol]: {
              retracementEnabled: fibRetracementEnabled,
              retracementPoints: fibRetracementPoints,
              extensionEnabled: fibExtensionEnabled,
              extensionPoints: fibExtensionPoints,
            },
          },
          fibRetracementEnabled: restoredFib.retracementEnabled,
          fibRetracementPoints:  restoredFib.retracementPoints,
          fibExtensionEnabled:   restoredFib.extensionEnabled,
          fibExtensionPoints:    restoredFib.extensionPoints,
          // Transient draw-in-progress state — always reset on symbol switch
          fibDrawingTool: null, fibPendingPoints: [],
          drawingTool: null,    drawingPendingPoint: null,
        })
      },

      setInterval: (interval) => {
        const { period, intervalConfig } = get()
        const meta = intervalConfig?.[interval]
        const valid = meta?.valid_periods ?? []
        const nextPeriod = valid.length === 0 || valid.includes(period)
          ? period
          : meta!.default_period
        set({ interval, period: nextPeriod })
      },

      setPeriod: (period) => set({ period }),

      addToWatchlist: (symbol) => {
        const { watchlist } = get()
        if (!watchlist.includes(symbol) && watchlist.length < 20) {
          set({ watchlist: [...watchlist, symbol] })
        }
      },

      removeFromWatchlist: (symbol) => {
        set({ watchlist: get().watchlist.filter((s) => s !== symbol) })
      },

      toggleIndicator: (name, params = {}) => {
        const { activeIndicators } = get()
        if (name in activeIndicators) {
          const next = { ...activeIndicators }
          delete next[name]
          set({ activeIndicators: next })
        } else {
          set({ activeIndicators: { ...activeIndicators, [name]: params } })
        }
      },

      setIndicatorColor: (id, color) =>
        set((state) => ({ indicatorColors: { ...state.indicatorColors, [id]: color } })),

      setIntervalConfig: (config) => set({ intervalConfig: config }),

      addAlert: (symbol, price, direction) =>
        set((state) => ({
          alerts: [
            ...state.alerts,
            { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, symbol, price, direction, triggered: false },
          ],
        })),

      removeAlert: (id) =>
        set((state) => ({ alerts: state.alerts.filter((a) => a.id !== id) })),

      markAlertTriggered: (id) =>
        set((state) => ({
          alerts: state.alerts.map((a) => (a.id === id ? { ...a, triggered: true } : a)),
        })),

      reorderWatchlist: (symbols) => set({ watchlist: symbols }),

      addPosition: (symbol, qty, avgCost, date) =>
        set((state) => ({
          positions: [
            ...state.positions,
            { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, symbol, qty, avgCost, date },
          ],
        })),

      removePosition: (id) =>
        set((state) => ({ positions: state.positions.filter((p) => p.id !== id) })),

      addDrawing: (drawing) => {
        const { activeSymbol, symbolDrawings } = get()
        const current = symbolDrawings[activeSymbol] ?? []
        set({ symbolDrawings: { ...symbolDrawings, [activeSymbol]: [...current, drawing] } })
      },
      removeDrawing: (id) => {
        const { activeSymbol, symbolDrawings } = get()
        const current = symbolDrawings[activeSymbol] ?? []
        set({ symbolDrawings: { ...symbolDrawings, [activeSymbol]: current.filter((d) => d.id !== id) } })
      },
      clearDrawings: () => {
        const { activeSymbol, symbolDrawings } = get()
        set({ symbolDrawings: { ...symbolDrawings, [activeSymbol]: [] } })
      },
      setDrawingTool: (tool) => set({ drawingTool: tool, drawingPendingPoint: null }),
      setDrawingPendingPoint: (pt) => set({ drawingPendingPoint: pt }),
      setHlineColor: (color) => set({ hlineColor: color }),
      setTrendlineColor: (color) => set({ trendlineColor: color }),

      toggleFibRetracement: () => {
        const { fibRetracementEnabled, fibRetracementPoints } = get()
        if (fibRetracementEnabled) {
          set({ fibRetracementEnabled: false, fibRetracementPoints: null, fibDrawingTool: null, fibPendingPoints: [] })
        } else {
          set({ fibRetracementEnabled: true })
          if (!fibRetracementPoints) get().startFibDraw('retracement')
        }
      },
      toggleFibExtension: () => {
        const { fibExtensionEnabled, fibExtensionPoints } = get()
        if (fibExtensionEnabled) {
          set({ fibExtensionEnabled: false, fibExtensionPoints: null, fibDrawingTool: null, fibPendingPoints: [] })
        } else {
          set({ fibExtensionEnabled: true })
          if (!fibExtensionPoints) get().startFibDraw('extension')
        }
      },
      startFibDraw: (tool) => set({ fibDrawingTool: tool, fibPendingPoints: [] }),
      addFibClick: (price) => {
        const { fibDrawingTool, fibPendingPoints } = get()
        if (!fibDrawingTool) return
        const pts = [...fibPendingPoints, price]
        if (fibDrawingTool === 'retracement' && pts.length === 2) {
          set({ fibRetracementPoints: [pts[0], pts[1]], fibDrawingTool: null, fibPendingPoints: [] })
        } else if (fibDrawingTool === 'extension' && pts.length === 3) {
          set({ fibExtensionPoints: [pts[0], pts[1], pts[2]], fibDrawingTool: null, fibPendingPoints: [] })
        } else {
          set({ fibPendingPoints: pts })
        }
      },
    }),
    {
      name: 'tradeview-store',
      version: 10,
      migrate: (persisted: unknown, version: number) => {
        const s = persisted as { watchlist?: string[]; activeIndicators?: Record<string, unknown>; indicatorColors?: Record<string, string>; symbolLayouts?: Record<string, unknown>; alerts?: Alert[]; positions?: Position[]; symbolDrawings?: Record<string, Drawing[]>; hlineColor?: string; trendlineColor?: string }
        const NON_US = /\.(BK|L|T|HK|SS|SZ|NS|BO|AX|TO|V)$|-USD$|-EUR$|-GBP$/i
        const filtered = (s.watchlist ?? []).filter((sym: string) => !NON_US.test(sym))
        const defaultIndicators = { ema_10: {}, ema_34: {}, ema_89: {}, ema_200: {}, macd: {}, stochrsi: {} }
        const defaultColors = { ema_10: '#F1F5F9', ema_34: '#EAB308', ema_89: '#60A5FA', ema_200: '#F97316', stochrsi: '#A78BFA' }
        return {
          ...s,
          watchlist: filtered.slice(0, 20),
          symbolLayouts: version < 2 ? {} : (s.symbolLayouts ?? {}),
          alerts: version < 4 ? [] : (s.alerts ?? []),
          positions: s.positions ?? [],
          hlineColor: s.hlineColor ?? '#F6C244',
          trendlineColor: s.trendlineColor ?? '#06B6D4',
          symbolFibonacci: (s as { symbolFibonacci?: Record<string, SymbolFib> }).symbolFibonacci ?? {},
          activeIndicators: version < 9 ? defaultIndicators : (s.activeIndicators ?? defaultIndicators),
          // v10: filter out trendlines with identical anchor timestamps (crash on setData)
          symbolDrawings: Object.fromEntries(
            Object.entries(s.symbolDrawings ?? {}).map(([sym, drawings]) => [
              sym,
              (drawings as Drawing[]).filter(d =>
                d.type !== 'trendline' || !d.p1 || !d.p2 || d.p1.time !== d.p2.time
              ),
            ])
          ),
          indicatorColors: { ...(s.indicatorColors ?? {}), ...defaultColors },
        }
      },
      partialize: (state) => ({
        activeSymbol: state.activeSymbol,
        period: state.period,
        interval: state.interval,
        watchlist: state.watchlist,
        alerts: state.alerts,
        positions: state.positions,
        symbolDrawings: state.symbolDrawings,
        hlineColor: state.hlineColor,
        trendlineColor: state.trendlineColor,
        activeIndicators: state.activeIndicators,
        indicatorColors: state.indicatorColors,
        symbolLayouts: state.symbolLayouts,
        symbolFibonacci: state.symbolFibonacci,
      }),
    }
  )
)
