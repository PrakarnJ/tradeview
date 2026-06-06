import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { IntervalMeta, OHLCVBar } from '@/api/market'

export interface IndicatorParams {
  period?: number
  fast?: number
  slow?: number
  signal?: number
  std?: number
}

interface AppState {
  activeSymbol: string
  period: string
  interval: string
  watchlist: string[]
  activeIndicators: Record<string, IndicatorParams>
  indicatorColors: Record<string, string>
  symbolLayouts: Record<string, Record<string, IndicatorParams>>   // per-symbol saved indicators
  intervalConfig: Record<string, IntervalMeta> | null

  crosshairBar: OHLCVBar | null
  setCrosshairBar: (bar: OHLCVBar | null) => void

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
      watchlist: ["AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "AVGO", "JPM", "V"],
      activeIndicators: {},
      indicatorColors: {},
      symbolLayouts: {},
      intervalConfig: null,

      crosshairBar: null,
      setCrosshairBar: (bar) => set({ crosshairBar: bar }),

      fibRetracementEnabled: false,
      fibRetracementPoints: null,
      fibExtensionEnabled: false,
      fibExtensionPoints: null,
      fibDrawingTool: null,
      fibPendingPoints: [],

      setSymbol: (symbol) => {
        const { activeSymbol, activeIndicators, symbolLayouts } = get()
        if (symbol === activeSymbol) return
        set({
          activeSymbol: symbol,
          // Save current symbol's indicators, restore new symbol's (or empty)
          symbolLayouts: { ...symbolLayouts, [activeSymbol]: activeIndicators },
          activeIndicators: symbolLayouts[symbol] ?? {},
          // Clear Fibonacci state when switching symbols
          fibRetracementEnabled: false, fibRetracementPoints: null,
          fibExtensionEnabled: false,   fibExtensionPoints: null,
          fibDrawingTool: null,          fibPendingPoints: [],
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
        if (!watchlist.includes(symbol) && watchlist.length < 10) {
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
      version: 3,
      migrate: (persisted: unknown, version: number) => {
        const s = persisted as { watchlist?: string[]; activeIndicators?: Record<string, unknown>; indicatorColors?: Record<string, string>; symbolLayouts?: Record<string, unknown> }
        const NON_US = /\.(BK|L|T|HK|SS|SZ|NS|BO|AX|TO|V)$|-USD$|-EUR$|-GBP$/i
        const filtered = (s.watchlist ?? []).filter((sym: string) => !NON_US.test(sym))
        return {
          ...s,
          watchlist: filtered.slice(0, 10),
          symbolLayouts: version < 2 ? {} : (s.symbolLayouts ?? {}),
        }
      },
      partialize: (state) => ({
        watchlist: state.watchlist,
        activeIndicators: state.activeIndicators,
        indicatorColors: state.indicatorColors,
        symbolLayouts: state.symbolLayouts,
      }),
    }
  )
)
