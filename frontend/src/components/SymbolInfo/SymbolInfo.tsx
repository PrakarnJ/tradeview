import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { fetchOHLCV, fetchPreMarket, type OHLCVBar, type PreMarketData } from '@/api/market'
import { useStore } from '@/store'
import { cn } from '@/lib/utils'

function fmt(n: number) {
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 1) return n.toFixed(2)
  return n.toFixed(4)
}

function fmtVol(n: number) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B'
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K'
  return n.toString()
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[9px] uppercase tracking-widest text-muted-foreground mr-0.5">{children}</span>
  )
}

function Divider() {
  return <span className="text-border mx-2 select-none">|</span>
}

export default function SymbolInfo() {
  const { activeSymbol, crosshairBar } = useStore()
  const [bar, setBar] = useState<OHLCVBar | null>(null)
  const [prev, setPrev] = useState<OHLCVBar | null>(null)
  const [loading, setLoading] = useState(true)
  const [preMarket, setPreMarket] = useState<PreMarketData | null>(null)

  useEffect(() => {
    setLoading(true)
    setPreMarket(null)
    fetchOHLCV(activeSymbol, '5d', '1d')
      .then((bars) => {
        if (bars.length >= 2) { setPrev(bars[bars.length - 2]); setBar(bars[bars.length - 1]) }
        else if (bars.length === 1) { setPrev(null); setBar(bars[0]) }
      })
      .catch(() => {})
      .finally(() => setLoading(false))

    fetchPreMarket(activeSymbol)
      .then((data) => { if (data.available) setPreMarket(data) })
      .catch(() => {})
  }, [activeSymbol])

  // When crosshair is active use hovered bar; intraday % = (close - open) / open
  // When crosshair is absent use last bar with day-over-day % vs previous close
  const displayBar = crosshairBar ?? bar
  const changePct = crosshairBar
    ? ((crosshairBar.close - crosshairBar.open) / crosshairBar.open) * 100
    : bar && prev ? ((bar.close - prev.close) / prev.close) * 100 : 0
  const isBull = changePct >= 0

  return (
    <div className="flex items-center gap-2 px-4 h-12 bg-surface-1 border-b border-border flex-shrink-0 overflow-x-auto">
      {loading ? (
        <div className="flex gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-4 w-16 rounded animate-shimmer" />
          ))}
        </div>
      ) : displayBar ? (
        <>
          <Badge variant="US">US</Badge>
          <span className="font-bold text-sm text-foreground tracking-wide flex-shrink-0">{activeSymbol}</span>

          <Divider />

          <span className="flex-shrink-0">
            <Label>O</Label>
            <span className="font-mono text-xs text-foreground">{fmt(displayBar.open)}</span>
          </span>
          <span className="flex-shrink-0">
            <Label>H</Label>
            <span className="font-mono text-xs text-bull">{fmt(displayBar.high)}</span>
          </span>
          <span className="flex-shrink-0">
            <Label>L</Label>
            <span className="font-mono text-xs text-bear">{fmt(displayBar.low)}</span>
          </span>
          <span className="flex-shrink-0">
            <Label>C</Label>
            <span className={cn('font-mono text-xs', isBull ? 'text-bull' : 'text-bear')}>{fmt(displayBar.close)}</span>
          </span>
          <span className="flex-shrink-0">
            <Label>V</Label>
            <span className="font-mono text-xs text-foreground">{fmtVol(displayBar.volume)}</span>
          </span>

          <Divider />

          <Badge variant={isBull ? 'bull' : 'bear'}>
            {isBull ? '+' : ''}{changePct.toFixed(2)}%
          </Badge>

          {crosshairBar && (
            <span className="text-[9px] text-muted-foreground ml-1 flex-shrink-0">intraday</span>
          )}

          {!crosshairBar && preMarket?.available && preMarket.price != null && (
            <>
              <Divider />
              <span className="flex items-center gap-1.5 flex-shrink-0">
                <span className="text-[9px] font-semibold uppercase tracking-widest text-amber-400">PRE</span>
                <span className="font-mono text-xs text-foreground">{fmt(preMarket.price)}</span>
                <span className={cn(
                  'font-mono text-xs',
                  (preMarket.change_pct ?? 0) >= 0 ? 'text-bull' : 'text-bear'
                )}>
                  {(preMarket.change_pct ?? 0) >= 0 ? '+' : ''}{(preMarket.change_pct ?? 0).toFixed(2)}%
                </span>
              </span>
            </>
          )}
        </>
      ) : (
        <span className="text-xs text-muted-foreground">No data for {activeSymbol}</span>
      )}
    </div>
  )
}
