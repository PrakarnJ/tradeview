import { useState, useEffect, useRef } from 'react'
import { BarChart2, MousePointer2, RefreshCw, Minus, TrendingUp, X, Trash2 } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader } from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'
import { useStore } from '@/store'
import { INDICATOR_COLORS, INDICATOR_COLOR_MAP } from '@/lib/design'
import { cn } from '@/lib/utils'

interface IndicatorRowProps {
  label: string
  description: string
  color: string
  active: boolean
  onToggle: () => void
  period?: number
  onPeriodChange?: (p: number) => void
  onColorChange?: (color: string) => void
}

function IndicatorRow({ label, description, color, active, onToggle, period, onPeriodChange, onColorChange }: IndicatorRowProps) {
  const [inputVal, setInputVal] = useState(period?.toString() ?? '')
  const colorInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setInputVal(period?.toString() ?? '')
  }, [period])

  function commit() {
    const n = parseInt(inputVal, 10)
    if (!isNaN(n) && n >= 1 && n <= 500 && onPeriodChange && n !== period) {
      onPeriodChange(n)
    } else {
      setInputVal(period?.toString() ?? '')
    }
  }

  return (
    <div
      className={cn(
        'flex items-center gap-3 px-4 py-3 transition-all duration-150 cursor-pointer',
        active ? 'bg-surface-3 border-l-2 border-primary' : 'border-l-2 border-transparent hover:bg-surface-2'
      )}
      onClick={onToggle}
    >
      <Switch checked={active} onCheckedChange={onToggle} onClick={(e) => e.stopPropagation()} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
        </div>
        <span className="text-[10px] text-muted-foreground">{description}</span>
      </div>
      {active && period !== undefined && onPeriodChange && (
        <Input
          type="number"
          value={inputVal}
          min={1}
          max={500}
          onChange={(e) => { e.stopPropagation(); setInputVal(e.target.value) }}
          onBlur={(e) => { e.stopPropagation(); commit() }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); commit() } }}
          onClick={(e) => e.stopPropagation()}
          className="w-14 h-7 text-xs text-center font-mono bg-surface-2 px-1"
        />
      )}
      {active && onColorChange && (
        <div className="relative flex-shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            style={{ backgroundColor: color }}
            className="w-5 h-5 rounded border border-white/20 cursor-pointer flex-shrink-0"
            onClick={() => colorInputRef.current?.click()}
            title="Change color"
          />
          <input
            ref={colorInputRef}
            type="color"
            value={color}
            className="sr-only"
            onChange={(e) => onColorChange(e.target.value)}
          />
        </div>
      )}
    </div>
  )
}

interface IndicatorPanelProps {
  open: boolean
  onClose: () => void
}

type SlotDef = {
  slotKey: string
  type: string
  label: string
  description: string
  defaultPeriod?: number
  hideColorPicker?: boolean
}

const OVERLAY_DEFS: SlotDef[] = [
  { slotKey: 'sma_0', type: 'sma', label: 'SMA', description: 'Simple Moving Average', defaultPeriod: 20 },
  { slotKey: 'sma_1', type: 'sma', label: 'SMA', description: 'Simple Moving Average', defaultPeriod: 50 },
  { slotKey: 'sma_2', type: 'sma', label: 'SMA', description: 'Simple Moving Average', defaultPeriod: 200 },
  { slotKey: 'ema_0', type: 'ema', label: 'EMA', description: 'Exponential Moving Average', defaultPeriod: 10 },
  { slotKey: 'ema_1', type: 'ema', label: 'EMA', description: 'Exponential Moving Average', defaultPeriod: 34 },
  { slotKey: 'ema_2', type: 'ema', label: 'EMA', description: 'Exponential Moving Average', defaultPeriod: 89 },
  { slotKey: 'ema_3', type: 'ema', label: 'EMA', description: 'Exponential Moving Average', defaultPeriod: 200 },
  { slotKey: 'bbands', type: 'bbands', label: 'Bollinger Bands', description: 'Period 20, StdDev 2' },
  { slotKey: 'vwap', type: 'vwap', label: 'VWAP', description: 'Volume Weighted Average Price' },
  { slotKey: 'buysell', type: 'buysell', label: 'Buy/Sell Signals', description: 'MACD(12/26/9) signal-line cross · ↑ buy  ↓ sell', hideColorPicker: true },
  { slotKey: 'signal_combined', type: 'signal_combined', label: 'Combined Signal', description: 'EMA(12/26) + RSI(14) + MACD · 2/3 conditions · ↑ B+ strong  ↑ B!! max', hideColorPicker: true },
]

const OSCILLATOR_DEFS: SlotDef[] = [
  { slotKey: 'rsi',   type: 'rsi',   label: 'RSI',         description: 'Relative Strength Index · Period 14 · OB/OS 70/30' },
  { slotKey: 'macd',  type: 'macd',  label: 'MACD',        description: 'Moving Avg Convergence · 12/26/9' },
  { slotKey: 'stoch', type: 'stoch', label: 'Stochastic',  description: '%K/%D momentum oscillator · 14/3 · OB/OS 80/20' },
  { slotKey: 'adx',   type: 'adx',   label: 'ADX',         description: 'Trend strength + ±DI · Period 14 · Strong >25' },
  { slotKey: 'atr',      type: 'atr',      label: 'ATR',         description: 'Average True Range · volatility · Period 14' },
  { slotKey: 'stochrsi', type: 'stochrsi', label: 'StochRSI',    description: 'Stochastic applied to RSI · 14/3/3 · OB/OS 80/20' },
]

function smaColor(period: number): string {
  return period <= 20 ? INDICATOR_COLORS.sma20 : period <= 50 ? INDICATOR_COLORS.sma50 : INDICATOR_COLORS.sma200
}

function emaColor(period: number): string {
  if (period <= 10) return INDICATOR_COLORS.ema10
  if (period <= 34) return INDICATOR_COLORS.ema34
  if (period <= 89) return INDICATOR_COLORS.ema89
  return INDICATOR_COLORS.ema200
}

export default function IndicatorPanel({ open, onClose }: IndicatorPanelProps) {
  const {
    activeSymbol,
    activeIndicators, toggleIndicator, indicatorColors, setIndicatorColor,
    fibRetracementEnabled, fibRetracementPoints,
    fibExtensionEnabled, fibExtensionPoints,
    fibDrawingTool, fibPendingPoints,
    toggleFibRetracement, toggleFibExtension, startFibDraw,
    symbolDrawings, drawingTool, drawingPendingPoint,
    hlineColor, trendlineColor,
    addDrawing, removeDrawing, clearDrawings, setDrawingTool, setHlineColor, setTrendlineColor,
  } = useStore()
  const fibAnyActive = fibRetracementEnabled || fibExtensionEnabled

  const drawings = symbolDrawings[activeSymbol] ?? []
  const hlines = drawings.filter((d) => d.type === 'hline')
  const trendlines = drawings.filter((d) => d.type === 'trendline')
  const hlineColorRef = useRef<HTMLInputElement>(null)
  const trendlineColorRef = useRef<HTMLInputElement>(null)

  const [slotPeriods, setSlotPeriods] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      OVERLAY_DEFS.filter((d) => d.defaultPeriod !== undefined).map((d) => [d.slotKey, d.defaultPeriod!])
    )
  )

  function getIndicatorId(def: SlotDef): string {
    if ((def.type === 'sma' || def.type === 'ema') && def.slotKey in slotPeriods) {
      return `${def.type}_${slotPeriods[def.slotKey]}`
    }
    return def.type
  }

  function getDefaultColor(def: SlotDef): string {
    const period = slotPeriods[def.slotKey]
    if (def.type === 'sma' && period !== undefined) return smaColor(period)
    if (def.type === 'ema' && period !== undefined) return emaColor(period)
    return INDICATOR_COLOR_MAP[def.type] ?? '#64748B'
  }

  function getColor(def: SlotDef): string {
    const id = getIndicatorId(def)
    return indicatorColors[id] ?? getDefaultColor(def)
  }

  function getLabel(def: SlotDef): string {
    const period = slotPeriods[def.slotKey]
    if ((def.type === 'sma' || def.type === 'ema') && period !== undefined) {
      return `${def.type.toUpperCase()} ${period}`
    }
    return def.label
  }

  function handleToggle(def: SlotDef) {
    toggleIndicator(getIndicatorId(def))
  }

  function handlePeriodChange(def: SlotDef, newPeriod: number) {
    const oldId = getIndicatorId(def)
    const newId = `${def.type}_${newPeriod}`
    if (oldId === newId) return
    const wasActive = oldId in activeIndicators
    // migrate any user-picked color to the new ID
    if (indicatorColors[oldId]) setIndicatorColor(newId, indicatorColors[oldId])
    setSlotPeriods((prev) => ({ ...prev, [def.slotKey]: newPeriod }))
    if (wasActive) {
      toggleIndicator(oldId)
      toggleIndicator(newId)
    }
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent>
        <SheetHeader>
          <BarChart2 className="w-4 h-4 text-primary" />
          <span className="font-semibold text-sm">Indicators</span>
        </SheetHeader>

        <div className="overflow-y-auto flex-1">
          <div className="px-4 pt-3 pb-1">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Overlays</p>
          </div>
          {OVERLAY_DEFS.map((def) => {
            const id = getIndicatorId(def)
            return (
              <IndicatorRow
                key={def.slotKey}
                label={getLabel(def)}
                description={def.description}
                color={getColor(def)}
                active={id in activeIndicators}
                onToggle={() => handleToggle(def)}
                period={def.defaultPeriod !== undefined ? slotPeriods[def.slotKey] : undefined}
                onPeriodChange={def.defaultPeriod !== undefined ? (p) => handlePeriodChange(def, p) : undefined}
                onColorChange={def.hideColorPicker ? undefined : (c) => setIndicatorColor(id, c)}
              />
            )
          })}

          <Separator className="my-2" />

          <div className="px-4 pt-1 pb-1">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Oscillators</p>
          </div>
          {OSCILLATOR_DEFS.map((def) => (
            <IndicatorRow
              key={def.slotKey}
              label={def.label}
              description={def.description}
              color={indicatorColors[def.type] ?? INDICATOR_COLOR_MAP[def.type] ?? '#64748B'}
              active={def.type in activeIndicators}
              onToggle={() => toggleIndicator(def.type)}
              onColorChange={(c) => setIndicatorColor(def.type, c)}
            />
          ))}

          <Separator className="my-2" />

          {/* Drawing Tools */}
          <div className="px-4 pt-1 pb-1">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Drawing Tools</p>
          </div>

          {/* H-Line */}
          <div className="px-4 py-2.5 flex flex-col gap-2 border-l-2 border-transparent">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Minus className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-[11px] font-medium text-foreground uppercase tracking-wider">Horizontal Line</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  style={{ backgroundColor: hlineColor }}
                  className="w-4 h-4 rounded border border-white/20 flex-shrink-0"
                  onClick={() => hlineColorRef.current?.click()}
                  title="Line color"
                />
                <input ref={hlineColorRef} type="color" value={hlineColor} className="sr-only" onChange={(e) => setHlineColor(e.target.value)} />
                <button
                  onClick={() => setDrawingTool(drawingTool === 'hline' ? null : 'hline')}
                  className={cn(
                    'flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors',
                    drawingTool === 'hline'
                      ? 'bg-primary text-white'
                      : 'bg-surface-2 text-muted-foreground hover:text-foreground'
                  )}
                >
                  {drawingTool === 'hline'
                    ? <><MousePointer2 className="w-3 h-3" /> Click chart</>
                    : 'Draw'}
                </button>
              </div>
            </div>
            {hlines.length > 0 && (
              <div className="space-y-1 pl-1">
                {hlines.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 text-[10px]">
                    <span className="w-6 border-t" style={{ borderColor: d.color }} />
                    <span className="flex-1 font-mono text-muted-foreground">${d.price!.toFixed(2)}</span>
                    <button onClick={() => removeDrawing(d.id)} className="text-muted-foreground hover:text-bear transition-colors">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Trend Line */}
          <div className="px-4 py-2.5 flex flex-col gap-2 border-l-2 border-transparent">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-[11px] font-medium text-foreground uppercase tracking-wider">Trend Line</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  style={{ backgroundColor: trendlineColor }}
                  className="w-4 h-4 rounded border border-white/20 flex-shrink-0"
                  onClick={() => trendlineColorRef.current?.click()}
                  title="Line color"
                />
                <input ref={trendlineColorRef} type="color" value={trendlineColor} className="sr-only" onChange={(e) => setTrendlineColor(e.target.value)} />
                <button
                  onClick={() => setDrawingTool(drawingTool === 'trendline' ? null : 'trendline')}
                  className={cn(
                    'flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors',
                    drawingTool === 'trendline'
                      ? 'bg-primary text-white'
                      : 'bg-surface-2 text-muted-foreground hover:text-foreground'
                  )}
                >
                  {drawingTool === 'trendline'
                    ? <><MousePointer2 className="w-3 h-3" /> {drawingPendingPoint ? 'Click P2' : 'Click P1'}</>
                    : 'Draw'}
                </button>
              </div>
            </div>
            {drawingTool === 'trendline' && drawingPendingPoint && (
              <div className="flex items-center gap-1.5 text-[10px] text-primary animate-pulse pl-1">
                <MousePointer2 className="w-3 h-3 flex-shrink-0" />
                P1 ${drawingPendingPoint.price.toFixed(2)} set · click P2 on chart
              </div>
            )}
            {trendlines.length > 0 && (
              <div className="space-y-1 pl-1">
                {trendlines.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 text-[10px]">
                    <span className="w-4 border-t" style={{ borderColor: d.color }} />
                    <span className="flex-1 font-mono text-muted-foreground">
                      ${d.p1!.price.toFixed(2)} → ${d.p2!.price.toFixed(2)}
                    </span>
                    <button onClick={() => removeDrawing(d.id)} className="text-muted-foreground hover:text-bear transition-colors">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {drawings.length > 0 && (
            <div className="px-4 pb-2">
              <button
                onClick={() => clearDrawings()}
                className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-bear transition-colors"
              >
                <Trash2 className="w-3 h-3" /> Clear all drawings
              </button>
            </div>
          )}

          <Separator className="my-1" />

          {/* Fibonacci Drawing Tools */}
          <div className="px-4 pt-1 pb-1">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Fibonacci</p>
          </div>

          {/* Retracement — 2 points */}
          <div
            className={cn(
              'flex items-start gap-3 px-4 py-3 transition-all duration-150',
              fibRetracementEnabled ? 'bg-surface-3 border-l-2 border-primary' : 'border-l-2 border-transparent hover:bg-surface-2 cursor-pointer'
            )}
            onClick={() => toggleFibRetracement()}
          >
            <Switch checked={fibRetracementEnabled} onCheckedChange={toggleFibRetracement} onClick={(e) => e.stopPropagation()} />
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">Fib Retracement</span>
                <span className="w-2 h-2 rounded-full flex-shrink-0 bg-yellow-400" />
              </div>
              <span className="text-[10px] text-muted-foreground">2-point · 0% → 100%</span>
              {fibRetracementEnabled && (
                fibDrawingTool === 'retracement' ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-primary animate-pulse mt-0.5">
                    <MousePointer2 className="w-3 h-3 flex-shrink-0" />
                    {fibPendingPoints.length === 0 ? 'Click P1 on chart' : `P1 $${fibPendingPoints[0].toFixed(2)} · click P2`}
                  </div>
                ) : fibRetracementPoints ? (
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-[10px] text-muted-foreground font-mono">
                      P1 ${fibRetracementPoints[0].toFixed(2)} → P2 ${fibRetracementPoints[1].toFixed(2)}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); startFibDraw('retracement') }}
                      className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-border hover:border-primary hover:text-primary transition-colors"
                    >
                      <RefreshCw className="w-2.5 h-2.5" /> Redraw
                    </button>
                  </div>
                ) : null
              )}
            </div>
          </div>

          {/* Extension — 3 points (A → B → C) */}
          <div
            className={cn(
              'flex items-start gap-3 px-4 py-3 transition-all duration-150',
              fibExtensionEnabled ? 'bg-surface-3 border-l-2 border-primary' : 'border-l-2 border-transparent hover:bg-surface-2 cursor-pointer'
            )}
            onClick={() => toggleFibExtension()}
          >
            <Switch checked={fibExtensionEnabled} onCheckedChange={toggleFibExtension} onClick={(e) => e.stopPropagation()} />
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">Fib Extension</span>
                <span className="w-2 h-2 rounded-full flex-shrink-0 bg-orange-400" />
              </div>
              <span className="text-[10px] text-muted-foreground">3-point A→B→C · 61.8% → 261.8%</span>
              {fibExtensionEnabled && (
                fibDrawingTool === 'extension' ? (
                  <div className="flex items-center gap-1.5 text-[11px] text-primary animate-pulse mt-0.5">
                    <MousePointer2 className="w-3 h-3 flex-shrink-0" />
                    {fibPendingPoints.length === 0 && 'Click A — impulse start'}
                    {fibPendingPoints.length === 1 && `A $${fibPendingPoints[0].toFixed(2)} · click B — impulse end`}
                    {fibPendingPoints.length === 2 && `A→B set · click C — retracement end`}
                  </div>
                ) : fibExtensionPoints ? (
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-[10px] text-muted-foreground font-mono">
                      A ${fibExtensionPoints[0].toFixed(2)} · B ${fibExtensionPoints[1].toFixed(2)} · C ${fibExtensionPoints[2].toFixed(2)}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); startFibDraw('extension') }}
                      className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-border hover:border-primary hover:text-primary transition-colors"
                    >
                      <RefreshCw className="w-2.5 h-2.5" /> Redraw
                    </button>
                  </div>
                ) : null
              )}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
