import { useEffect, useRef, useCallback, useState } from 'react'
import {
  createChart,
  CrosshairMode,
  LineStyle,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type SeriesType,
  type LogicalRange,
  type IPriceLine,
  createSeriesMarkers,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts'
import { useStore } from '@/store'
import { fetchOHLCV, fetchIndicators, type IndicatorPoint, type OHLCVBar, type Quote } from '@/api/market'
import { CHART_COLORS, INDICATOR_COLORS } from '@/lib/design'
import { toast } from '@/hooks/useToast'
import ChartSkeleton from './ChartSkeleton'

type LineS = ISeriesApi<'Line'>

interface SeriesRefs {
  candle: ISeriesApi<'Candlestick'> | null
  volume: ISeriesApi<'Histogram'> | null
  overlays: Record<string, ISeriesApi<SeriesType>[]>
  signalMarkersPlugin: ISeriesMarkersPluginApi<Time> | null
}

const COMPARE_COLOR = '#A78BFA'

interface ChartProps {
  compareSymbol?: string
  onCompareError?: () => void
}

const FIB_RETRACEMENT_LEVELS = [
  { ratio: 0,     label: '0.0%',  color: 'rgba(255,255,255,0.55)' },
  { ratio: 0.236, label: '23.6%', color: '#5b8ff9' },
  { ratio: 0.382, label: '38.2%', color: '#61d9a5' },
  { ratio: 0.5,   label: '50.0%', color: '#f6c244' },
  { ratio: 0.618, label: '61.8%', color: '#f04864' },
  { ratio: 0.786, label: '78.6%', color: '#9b59b6' },
  { ratio: 1,     label: '100%',  color: 'rgba(255,255,255,0.55)' },
]

const FIB_EXTENSION_LEVELS = [
  { ratio: 0,     label: 'C  0%',   color: 'rgba(255,255,255,0.40)' },
  { ratio: 0.618, label: '61.8%',   color: '#61d9a5' },
  { ratio: 1.0,   label: '100%',    color: '#f6c244' },
  { ratio: 1.272, label: '127.2%',  color: '#e87d4d' },
  { ratio: 1.618, label: '161.8%',  color: '#e84d0d' },
  { ratio: 2.618, label: '261.8%',  color: '#c0392b' },
]

const BASE_CHART_OPTIONS = {
  layout: {
    background: { color: CHART_COLORS.background },
    textColor: CHART_COLORS.text,
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 11,
  },
  grid: {
    vertLines: { color: CHART_COLORS.grid },
    horzLines: { color: CHART_COLORS.grid },
  },
  crosshair: {
    mode: CrosshairMode.Normal,
    vertLine: { color: CHART_COLORS.crosshair, labelBackgroundColor: CHART_COLORS.crosshairLabel },
    horzLine: { color: CHART_COLORS.crosshair, labelBackgroundColor: CHART_COLORS.crosshairLabel },
  },
  rightPriceScale: { borderColor: CHART_COLORS.border },
  timeScale: { borderColor: CHART_COLORS.border, timeVisible: true, secondsVisible: false },
  handleScroll: true,
  handleScale: true,
}

const WS_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:7000').replace(/^http/, 'ws') + '/ws/quotes'

// Volume-weighted candle styling, shared by the static load and live updates so
// a real-time candle keeps the same shading as the bars around it.
function styledCandle(b: OHLCVBar, avgVol: number) {
  const alpha = (0.35 + 0.65 * Math.min(b.volume / (avgVol || b.volume || 1), 2) / 2).toFixed(2)
  const bull = b.close >= b.open
  const body = bull ? `rgba(34,197,94,${alpha})` : `rgba(239,68,68,${alpha})`
  const wick = bull ? `rgba(22,163,74,${alpha})` : `rgba(220,38,38,${alpha})`
  return { time: b.time as unknown as string, open: b.open, high: b.high, low: b.low, close: b.close, color: body, borderColor: body, wickColor: wick }
}

export default function Chart({ compareSymbol, onCompareError }: ChartProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const rsiContainerRef = useRef<HTMLDivElement>(null)
  const macdContainerRef = useRef<HTMLDivElement>(null)
  const stochrsiContainerRef = useRef<HTMLDivElement>(null)

  const mainChartRef = useRef<IChartApi | null>(null)
  const rsiChartRef = useRef<IChartApi | null>(null)
  const macdChartRef = useRef<IChartApi | null>(null)
  const stochrsiChartRef = useRef<IChartApi | null>(null)

  const seriesRef = useRef<SeriesRefs>({ candle: null, volume: null, overlays: {}, signalMarkersPlugin: null })
  const rsiSeriesRef = useRef<LineS | null>(null)
  const macdSeriesRefs = useRef<{
    macd: LineS | null
    signal: LineS | null
    hist: ISeriesApi<'Histogram'> | null
  }>({ macd: null, signal: null, hist: null })
  const stochRsiSeriesRefs = useRef<{ k: LineS | null; d: LineS | null }>({ k: null, d: null })
  const compareSeriesRef = useRef<LineS | null>(null)

  const {
    activeSymbol, period, interval, activeIndicators, indicatorColors,
    fibRetracementEnabled, fibRetracementPoints,
    fibExtensionEnabled, fibExtensionPoints,
    fibDrawingTool, fibPendingPoints,
    addFibClick,
    symbolDrawings, drawingTool,
    srLevels,
  } = useStore()
  const [loading, setLoading] = useState(true)
  const fibLinesRef = useRef<IPriceLine[]>([])
  const srLinesRef  = useRef<IPriceLine[]>([])
  const hlineDrawingsRef = useRef<Map<string, IPriceLine>>(new Map())
  const trendlineDrawingsRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map())

  // Live-update state: the last (in-progress) candle and the historical avg
  // volume, used to merge real-time quotes into the current bar.
  const lastBarRef = useRef<OHLCVBar | null>(null)
  const avgVolRef = useRef<number>(0)

  const hasRsi      = 'rsi'      in activeIndicators
  const hasMacd     = 'macd'     in activeIndicators
  const hasStochRsi = 'stochrsi' in activeIndicators

  // Initialize main chart
  useEffect(() => {
    if (!containerRef.current) return

    const chart = createChart(containerRef.current, {
      ...BASE_CHART_OPTIONS,
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
    })

    const candle = chart.addSeries(CandlestickSeries, {
      upColor: CHART_COLORS.bull,
      downColor: CHART_COLORS.bear,
      borderUpColor: CHART_COLORS.bullWick,
      borderDownColor: CHART_COLORS.bearWick,
      wickUpColor: CHART_COLORS.bullWick,
      wickDownColor: CHART_COLORS.bearWick,
    })

    const volume = chart.addSeries(HistogramSeries, {
      color: CHART_COLORS.volumeBull,
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    })
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } })

    mainChartRef.current = chart
    seriesRef.current.candle = candle
    seriesRef.current.volume = volume

    const ro = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        })
      }
    })
    ro.observe(containerRef.current)

    const crosshairHandler = (param: Parameters<Parameters<typeof chart.subscribeCrosshairMove>[0]>[0]) => {
      const cs = seriesRef.current.candle
      const vs = seriesRef.current.volume
      if (!param.time || !cs || !param.point || param.point.x < 0 || param.point.y < 0) {
        useStore.getState().setCrosshairBar(null)
        return
      }
      const cd = param.seriesData.get(cs) as { open: number; high: number; low: number; close: number } | undefined
      const vd = vs ? (param.seriesData.get(vs) as { value: number } | undefined) : undefined
      if (!cd) { useStore.getState().setCrosshairBar(null); return }
      useStore.getState().setCrosshairBar({
        time: param.time as unknown as number,
        open: cd.open, high: cd.high, low: cd.low, close: cd.close,
        volume: vd?.value ?? 0,
      })
    }
    chart.subscribeCrosshairMove(crosshairHandler)

    return () => {
      chart.unsubscribeCrosshairMove(crosshairHandler)
      useStore.getState().setCrosshairBar(null)
      ro.disconnect()
      chart.remove()
      mainChartRef.current = null
      seriesRef.current = { candle: null, volume: null, overlays: {}, signalMarkersPlugin: null }
      compareSeriesRef.current = null
    }
  }, [])

  // RSI sub-chart lifecycle
  useEffect(() => {
    if (hasRsi && rsiContainerRef.current && !rsiChartRef.current) {
      const chart = createChart(rsiContainerRef.current, {
        ...BASE_CHART_OPTIONS,
        width: rsiContainerRef.current.clientWidth,
        height: 96,
        timeScale: { ...BASE_CHART_OPTIONS.timeScale, visible: false },
        rightPriceScale: { ...BASE_CHART_OPTIONS.rightPriceScale, scaleMargins: { top: 0.1, bottom: 0.1 } },
      })
      const rsiSeries = chart.addSeries(LineSeries, { color: INDICATOR_COLORS.rsi, lineWidth: 2 })
      rsiSeries.createPriceLine({ price: 70, color: 'rgba(239,68,68,0.7)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OB' })
      rsiSeries.createPriceLine({ price: 50, color: 'rgba(100,116,139,0.4)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' })
      rsiSeries.createPriceLine({ price: 30, color: 'rgba(34,197,94,0.7)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OS' })
      rsiSeriesRef.current = rsiSeries
      rsiChartRef.current = chart
      const ro = new ResizeObserver(() => {
        if (rsiContainerRef.current) chart.applyOptions({ width: rsiContainerRef.current.clientWidth })
      })
      rsiContainerRef.current && ro.observe(rsiContainerRef.current)
    }
    if (!hasRsi && rsiChartRef.current) {
      rsiChartRef.current.remove()
      rsiChartRef.current = null
      rsiSeriesRef.current = null
    }
  }, [hasRsi])

  // MACD sub-chart lifecycle
  useEffect(() => {
    if (hasMacd && macdContainerRef.current && !macdChartRef.current) {
      const chart = createChart(macdContainerRef.current, {
        ...BASE_CHART_OPTIONS,
        width: macdContainerRef.current.clientWidth,
        height: 112,
        timeScale: { ...BASE_CHART_OPTIONS.timeScale, visible: false },
      })
      macdSeriesRefs.current.macd = chart.addSeries(LineSeries, { color: INDICATOR_COLORS.macd, lineWidth: 2 })
      macdSeriesRefs.current.signal = chart.addSeries(LineSeries, { color: INDICATOR_COLORS.macdSignal, lineWidth: 2 })
      const hist = chart.addSeries(HistogramSeries, { color: INDICATOR_COLORS.macdHistPos })
      hist.createPriceLine({ price: 0, color: 'rgba(100,116,139,0.5)', lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: false, title: '' })
      macdSeriesRefs.current.hist = hist
      macdChartRef.current = chart
      const ro = new ResizeObserver(() => {
        if (macdContainerRef.current) chart.applyOptions({ width: macdContainerRef.current.clientWidth })
      })
      macdContainerRef.current && ro.observe(macdContainerRef.current)
    }
    if (!hasMacd && macdChartRef.current) {
      macdChartRef.current.remove()
      macdChartRef.current = null
      macdSeriesRefs.current = { macd: null, signal: null, hist: null }
    }
  }, [hasMacd])

  // StochRSI sub-chart lifecycle
  useEffect(() => {
    if (hasStochRsi && stochrsiContainerRef.current && !stochrsiChartRef.current) {
      const chart = createChart(stochrsiContainerRef.current, {
        ...BASE_CHART_OPTIONS,
        width: stochrsiContainerRef.current.clientWidth,
        height: 96,
        timeScale: { ...BASE_CHART_OPTIONS.timeScale, visible: false },
        rightPriceScale: { ...BASE_CHART_OPTIONS.rightPriceScale, scaleMargins: { top: 0.1, bottom: 0.1 } },
      })
      const kSeries = chart.addSeries(LineSeries, { color: INDICATOR_COLORS.stochRsiK, lineWidth: 2 })
      const dSeries = chart.addSeries(LineSeries, { color: INDICATOR_COLORS.stochRsiD, lineWidth: 1 })
      kSeries.createPriceLine({ price: 80, color: 'rgba(239,68,68,0.6)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OB' })
      kSeries.createPriceLine({ price: 20, color: 'rgba(34,197,94,0.6)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OS' })
      stochRsiSeriesRefs.current = { k: kSeries, d: dSeries }
      stochrsiChartRef.current = chart
      const ro = new ResizeObserver(() => {
        if (stochrsiContainerRef.current) chart.applyOptions({ width: stochrsiContainerRef.current.clientWidth })
      })
      stochrsiContainerRef.current && ro.observe(stochrsiContainerRef.current)
    }
    if (!hasStochRsi && stochrsiChartRef.current) {
      stochrsiChartRef.current.remove()
      stochrsiChartRef.current = null
      stochRsiSeriesRefs.current = { k: null, d: null }
    }
  }, [hasStochRsi])

  // Sync sub-pane timescales with main chart
  useEffect(() => {
    const main = mainChartRef.current
    if (!main) return
    const handler = (range: LogicalRange | null) => {
      if (!range) return
      rsiChartRef.current?.timeScale().setVisibleLogicalRange(range)
      macdChartRef.current?.timeScale().setVisibleLogicalRange(range)
      stochrsiChartRef.current?.timeScale().setVisibleLogicalRange(range)
    }
    main.timeScale().subscribeVisibleLogicalRangeChange(handler)
    return () => main.timeScale().unsubscribeVisibleLogicalRangeChange(handler)
  }, [hasRsi, hasMacd, hasStochRsi])

  // ── Fibonacci ─────────────────────────────────────────────────────────────

  // Collect clicks for whichever tool is in drawing mode
  useEffect(() => {
    const chart = mainChartRef.current
    const candle = seriesRef.current.candle
    if (!fibDrawingTool || !chart || !candle) return

    const handler = (param: Parameters<Parameters<typeof chart.subscribeClick>[0]>[0]) => {
      if (!param.point) return
      const price = candle.coordinateToPrice(param.point.y)
      if (price === null) return
      useStore.getState().addFibClick(price)
    }

    chart.subscribeClick(handler)
    return () => chart.unsubscribeClick(handler)
  }, [fibDrawingTool])

  // Draw / clear Fibonacci price lines whenever points or enabled flags change
  useEffect(() => {
    const candle = seriesRef.current.candle
    if (!candle) return

    fibLinesRef.current.forEach((l) => { try { candle.removePriceLine(l) } catch {} })
    fibLinesRef.current = []

    const addLine = (price: number, label: string, color: string) => {
      fibLinesRef.current.push(candle.createPriceLine({
        price, color, lineWidth: 1, lineStyle: LineStyle.Dashed,
        axisLabelVisible: true, title: `${label}  $${price.toFixed(2)}`,
      }))
    }

    if (fibRetracementEnabled && fibRetracementPoints) {
      const [p1, p2] = fibRetracementPoints
      FIB_RETRACEMENT_LEVELS.forEach(({ ratio, label, color }) =>
        addLine(p1 + (p2 - p1) * ratio, label, color))
    }

    if (fibExtensionEnabled && fibExtensionPoints) {
      const [A, B, C] = fibExtensionPoints
      FIB_EXTENSION_LEVELS.forEach(({ ratio, label, color }) =>
        addLine(C + (B - A) * ratio, label, color))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fibRetracementEnabled, fibRetracementPoints, fibExtensionEnabled, fibExtensionPoints])

  // ── Trend lines & H-Lines ─────────────────────────────────────────────────

  const renderDrawings = useCallback(() => {
    const main = mainChartRef.current
    const candle = seriesRef.current.candle
    if (!main || !candle) return

    hlineDrawingsRef.current.forEach((pl) => { try { candle.removePriceLine(pl) } catch {} })
    hlineDrawingsRef.current.clear()
    trendlineDrawingsRef.current.forEach((s) => { try { main.removeSeries(s) } catch {} })
    trendlineDrawingsRef.current.clear()

    const { symbolDrawings: sd, activeSymbol: sym } = useStore.getState()
    for (const d of (sd[sym] ?? [])) {
      if (d.type === 'hline' && d.price !== undefined) {
        const pl = candle.createPriceLine({
          price: d.price, color: d.color, lineWidth: 1,
          lineStyle: LineStyle.Solid, axisLabelVisible: true,
          title: `H $${d.price.toFixed(2)}`,
        })
        hlineDrawingsRef.current.set(d.id, pl)
      } else if (d.type === 'trendline' && d.p1 && d.p2) {
        const s = main.addSeries(LineSeries, {
          color: d.color, lineWidth: 1,
          priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
        })
        const pts = [
          { time: d.p1.time, value: d.p1.price },
          { time: d.p2.time, value: d.p2.price },
        ].sort((a, b) => a.time - b.time)
        if (pts[0].time === pts[1].time) { try { main.removeSeries(s) } catch {} ; continue }
        s.setData(pts.map((p) => ({ time: p.time as unknown as string, value: p.value })))
        trendlineDrawingsRef.current.set(d.id, s)
      }
    }
  }, [])

  // Re-render drawings whenever they change or symbol switches
  useEffect(() => { renderDrawings() }, [symbolDrawings, activeSymbol, renderDrawings])

  // ── S/R price lines ───────────────────────────────────────────────────────

  const renderSRLines = useCallback(() => {
    const candle = seriesRef.current.candle
    if (!candle) return

    srLinesRef.current.forEach((l) => { try { candle.removePriceLine(l) } catch {} })
    srLinesRef.current = []

    const { srLevels: sr, activeSymbol: sym } = useStore.getState()
    if (!sr || sr.symbol !== sym) return

    const lineStyle = (strength: string) =>
      strength === 'STRONG' ? LineStyle.Solid
      : strength === 'MODERATE' ? LineStyle.Dashed
      : LineStyle.SparseDotted

    const lineWidth = (strength: string): 1 | 2 => strength === 'STRONG' ? 2 : 1

    for (const level of sr.support_levels) {
      srLinesRef.current.push(candle.createPriceLine({
        price: level.price,
        color: '#22C55E',
        lineWidth: lineWidth(level.strength),
        lineStyle: lineStyle(level.strength),
        axisLabelVisible: true,
        title: 'S',
      }))
    }

    for (const level of sr.resistance_levels) {
      srLinesRef.current.push(candle.createPriceLine({
        price: level.price,
        color: '#EF4444',
        lineWidth: lineWidth(level.strength),
        lineStyle: lineStyle(level.strength),
        axisLabelVisible: true,
        title: 'R',
      }))
    }
  }, [])

  useEffect(() => { renderSRLines() }, [srLevels, activeSymbol, renderSRLines])

  // Click handler for hline / trendline drawing modes
  useEffect(() => {
    const chart = mainChartRef.current
    const candle = seriesRef.current.candle
    if (!drawingTool || !chart || !candle) return

    const handler = (param: Parameters<Parameters<typeof chart.subscribeClick>[0]>[0]) => {
      if (!param.point || !param.time) return
      const price = candle.coordinateToPrice(param.point.y)
      if (price === null) return
      const time = param.time as unknown as number
      const store = useStore.getState()

      if (store.drawingTool === 'hline') {
        store.addDrawing({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          type: 'hline', color: store.hlineColor, price,
        })
      } else if (store.drawingTool === 'trendline') {
        if (!store.drawingPendingPoint) {
          store.setDrawingPendingPoint({ time, price })
        } else {
          store.addDrawing({
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            type: 'trendline', color: store.trendlineColor,
            p1: store.drawingPendingPoint,
            p2: { time, price },
          })
          store.setDrawingPendingPoint(null)
        }
      }
    }

    chart.subscribeClick(handler)
    return () => chart.unsubscribeClick(handler)
  }, [drawingTool])

  // ── Comparison overlay ───────────────────────────────────────────────────

  useEffect(() => {
    const main = mainChartRef.current

    if (compareSeriesRef.current && main) {
      try { main.removeSeries(compareSeriesRef.current) } catch {}
      compareSeriesRef.current = null
      main.priceScale('left').applyOptions({ visible: false })
    }

    if (!compareSymbol || !main) return

    let ignored = false

    fetchOHLCV(compareSymbol, period, interval)
      .then((bars) => {
        if (ignored) return
        if (!bars.length || !mainChartRef.current) {
          onCompareError?.()
          toast({ title: `No data for ${compareSymbol}`, variant: 'destructive' })
          return
        }
        const chart = mainChartRef.current
        const baseClose = bars[0].close

        const series = chart.addSeries(LineSeries, {
          color: COMPARE_COLOR,
          lineWidth: 2,
          priceScaleId: 'left',
          priceLineVisible: false,
          lastValueVisible: true,
          crosshairMarkerVisible: true,
          title: compareSymbol,
        })

        chart.priceScale('left').applyOptions({
          visible: true,
          scaleMargins: { top: 0.1, bottom: 0.1 },
          borderColor: CHART_COLORS.border,
        })

        series.setData(
          bars.map((b) => ({
            time: b.time as unknown as string,
            value: (b.close / baseClose - 1) * 100,
          }))
        )

        compareSeriesRef.current = series
      })
      .catch(() => {
        if (!ignored) {
          onCompareError?.()
          toast({ title: `Cannot compare "${compareSymbol}"`, description: 'Symbol not found or unavailable', variant: 'destructive' })
        }
      })

    return () => { ignored = true }
  }, [compareSymbol, period, interval, onCompareError])

  // ─────────────────────────────────────────────────────────────────────────

  const loadData = useCallback(async () => {
    const main = mainChartRef.current
    const { candle, volume } = seriesRef.current
    if (!main || !candle || !volume) return

    // Drop any stale live candle until the new symbol's data is in place.
    lastBarRef.current = null

    setLoading(true)
    try {
      const rawBars = await fetchOHLCV(activeSymbol, period, interval)
      if (!rawBars.length) return

      // Deduplicate and sort — lightweight-charts requires strictly ascending timestamps
      const seen = new Set<number>()
      const bars = rawBars
        .sort((a, b) => a.time - b.time)
        .filter(b => { if (seen.has(b.time)) return false; seen.add(b.time); return true })

      // Volume-weighted candle shading: high-volume bars are brighter
      const avgVol = bars.reduce((s, b) => s + b.volume, 0) / bars.length
      candle.setData(bars.map((b) => styledCandle(b, avgVol)))

      // Remember the last (in-progress) bar so live quotes can update it in place
      avgVolRef.current = avgVol
      lastBarRef.current = { ...bars[bars.length - 1] }

      volume.setData(bars.map((b) => ({
        time: b.time as unknown as string,
        value: b.volume,
        color: b.close >= b.open ? CHART_COLORS.volumeBull : CHART_COLORS.volumeBear,
      })))

      // Clear old overlay series
      Object.values(seriesRef.current.overlays).flat().forEach((s) => {
        try { main.removeSeries(s) } catch {}
      })
      seriesRef.current.overlays = {}
      seriesRef.current.signalMarkersPlugin?.setMarkers([])

      // Fetch and render indicators
      const indicatorKeys = Object.keys(activeIndicators)
      if (indicatorKeys.length) {
        const data = await fetchIndicators(activeSymbol, period, interval, indicatorKeys)
        renderIndicators(data, main)
      }

      main.timeScale().fitContent()
      renderDrawings()
      renderSRLines()
    } catch (e) {
      console.error('Failed to load chart data:', e)
      toast({
        title: 'Failed to load data',
        description: e instanceof Error ? e.message : 'Network error',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [activeSymbol, period, interval, activeIndicators, renderSRLines])

  function toTime(p: IndicatorPoint) {
    return p.time as unknown as string
  }

  function resolveColor(key: string, fallback: string): string {
    return indicatorColors[key] ?? fallback
  }

  function renderIndicators(data: Record<string, IndicatorPoint[]>, main: IChartApi) {
    for (const [key, points] of Object.entries(data)) {
      if (key.startsWith('ema_')) {
        const p = parseInt(key.split('_')[1])
        const def = p <= 10 ? INDICATOR_COLORS.ema10 : p <= 34 ? INDICATOR_COLORS.ema34 : p <= 89 ? INDICATOR_COLORS.ema89 : INDICATOR_COLORS.ema200
        const color = resolveColor(key, def)
        const s = main.addSeries(LineSeries, { color, lineWidth: 1, priceLineVisible: false })
        s.setData(points.filter((pt) => pt.value != null).map((pt) => ({ time: toTime(pt), value: pt.value! })))
        seriesRef.current.overlays[key] = [s]

      } else if (key === 'rsi' && rsiSeriesRef.current) {
        rsiSeriesRef.current.setData(
          points.filter((pt) => pt.value != null).map((pt) => ({ time: toTime(pt), value: pt.value! }))
        )

      } else if (key === 'macd') {
        const { macd: ml, signal: sl, hist: hl } = macdSeriesRefs.current
        const valid = points.filter((pt) => pt.macd != null)
        ml?.setData(valid.map((pt) => ({ time: toTime(pt), value: pt.macd! })))
        sl?.setData(valid.map((pt) => ({ time: toTime(pt), value: pt.signal! })))
        hl?.setData(valid.map((pt) => ({
          time: toTime(pt),
          value: pt.histogram!,
          color: pt.histogram! >= 0 ? INDICATOR_COLORS.macdHistPos : INDICATOR_COLORS.macdHistNeg,
        })))

      } else if (key === 'buysell') {
        const candle = seriesRef.current.candle
        if (!candle) return
        const markers: SeriesMarker<Time>[] = points
          .filter((pt) => pt.buysell != null)
          .map((pt) => ({
            time: pt.time as unknown as Time,
            position: pt.buysell === 'buy' ? 'belowBar' : 'aboveBar',
            color: pt.buysell === 'buy' ? INDICATOR_COLORS.buySellBuy : INDICATOR_COLORS.buySellSell,
            shape: pt.buysell === 'buy' ? 'arrowUp' : 'arrowDown',
            text: pt.buysell === 'buy' ? 'B' : 'S',
            size: 1,
          }))
        if (!seriesRef.current.signalMarkersPlugin) {
          seriesRef.current.signalMarkersPlugin = createSeriesMarkers(candle, markers)
        } else {
          seriesRef.current.signalMarkersPlugin.setMarkers(markers)
        }

      } else if (key === 'stochrsi') {
        const { k: kl, d: dl } = stochRsiSeriesRefs.current
        const valid = points.filter((pt) => pt.k != null)
        kl?.setData(valid.map((pt) => ({ time: toTime(pt), value: pt.k! })))
        dl?.setData(valid.map((pt) => ({ time: toTime(pt), value: pt.d! })))
      }
    }
  }

  useEffect(() => { loadData() }, [loadData])

  // Real-time: stream live quotes for the active symbol and update the current
  // (last) candle in place — extend high/low, follow the live close.
  useEffect(() => {
    let destroyed = false
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined
    let ws: WebSocket | null = null
    const target = activeSymbol.toUpperCase()

    function applyQuote(q: Quote) {
      const candle = seriesRef.current.candle
      const volume = seriesRef.current.volume
      const last = lastBarRef.current
      if (!candle || !volume || !last) return
      const merged: OHLCVBar = {
        time: last.time,
        open: last.open,
        high: Math.max(last.high, q.close),
        low: Math.min(last.low, q.close),
        close: q.close,
        volume: q.volume || last.volume,
      }
      lastBarRef.current = merged
      candle.update(styledCandle(merged, avgVolRef.current))
      volume.update({
        time: merged.time as unknown as string,
        value: merged.volume,
        color: merged.close >= merged.open ? CHART_COLORS.volumeBull : CHART_COLORS.volumeBear,
      })
    }

    function connect() {
      if (destroyed) return
      ws = new WebSocket(WS_URL)
      ws.onopen = () => ws?.send(JSON.stringify({ type: 'subscribe', symbols: [target] }))
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string)
          if (msg.type === 'quotes') {
            const q = (msg.data as Record<string, Quote>)[target]
            if (q) applyQuote(q)
          }
        } catch {}
      }
      ws.onclose = () => {
        if (!destroyed) reconnectTimer = setTimeout(connect, 5000)
      }
    }

    connect()
    return () => {
      destroyed = true
      clearTimeout(reconnectTimer)
      ws?.close()
    }
  }, [activeSymbol])

  // Recolor overlay series without refetching data
  useEffect(() => {
    for (const [key, series] of Object.entries(seriesRef.current.overlays)) {
      if (!series.length) continue
      let color: string | undefined
      if (key.startsWith('ema_')) {
        const p = parseInt(key.split('_')[1])
        color = indicatorColors[key] ?? (p <= 10 ? INDICATOR_COLORS.ema10 : p <= 34 ? INDICATOR_COLORS.ema34 : p <= 89 ? INDICATOR_COLORS.ema89 : INDICATOR_COLORS.ema200)
      }
      if (color) series.forEach((s) => s.applyOptions({ color }))
    }
    rsiSeriesRef.current?.applyOptions({ color: indicatorColors['rsi'] ?? INDICATOR_COLORS.rsi })
    macdSeriesRefs.current.macd?.applyOptions({ color: indicatorColors['macd'] ?? INDICATOR_COLORS.macd })
  }, [indicatorColors])

  return (
    <div className="flex flex-col w-full h-full">
      <div className="relative flex-1 w-full">
        <div ref={containerRef} className="absolute inset-0" style={{ cursor: (fibDrawingTool || drawingTool) ? 'crosshair' : undefined }} />
        {loading && (
          <div className="absolute inset-0 z-10 bg-background">
            <ChartSkeleton />
          </div>
        )}
      </div>
      {hasRsi && (
        <div className="border-t border-border flex-shrink-0">
          <div className="flex items-center gap-2 px-3 py-1 bg-background">
            <span className="text-[10px] font-mono text-accent-cyan uppercase tracking-widest">RSI 14</span>
            <span className="text-[10px] text-muted-foreground">70 / 30</span>
          </div>
          <div ref={rsiContainerRef} className="w-full" style={{ height: 96 }} />
        </div>
      )}
      {hasMacd && (
        <div className="border-t border-border flex-shrink-0">
          <div className="flex items-center gap-2 px-3 py-1 bg-background">
            <span className="text-[10px] font-mono text-primary uppercase tracking-widest">MACD (12, 26, 9)</span>
          </div>
          <div ref={macdContainerRef} className="w-full" style={{ height: 112 }} />
        </div>
      )}
      {hasStochRsi && (
        <div className="border-t border-border flex-shrink-0">
          <div className="flex items-center gap-2 px-3 py-1 bg-background">
            <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: INDICATOR_COLORS.stochRsiK }}>StochRSI</span>
            <span className="text-[10px] text-muted-foreground">
              <span style={{ color: INDICATOR_COLORS.stochRsiK }}>%K</span>
              {' / '}
              <span style={{ color: INDICATOR_COLORS.stochRsiD }}>%D</span>
              {' · 14/3/3 · 80/20'}
            </span>
          </div>
          <div ref={stochrsiContainerRef} className="w-full" style={{ height: 96 }} />
        </div>
      )}
    </div>
  )
}
