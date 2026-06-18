import { useState } from 'react'
import { Layers, RefreshCw, AlertCircle, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { fetchSRAnalysis, type SRAnalysisResponse, type SRLevel } from '@/api/market'
import { useStore } from '@/store'
import { cn } from '@/lib/utils'

function fmt(n: number) {
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 1) return n.toFixed(2)
  return n.toFixed(4)
}

function BiasBadge({ bias }: { bias: SRAnalysisResponse['bias'] }) {
  if (bias === 'BULLISH') return (
    <div className="flex items-center gap-1.5">
      <TrendingUp className="w-3.5 h-3.5 text-bull" />
      <span className="text-xs font-bold text-bull tracking-wider">BULLISH</span>
    </div>
  )
  if (bias === 'BEARISH') return (
    <div className="flex items-center gap-1.5">
      <TrendingDown className="w-3.5 h-3.5 text-bear" />
      <span className="text-xs font-bold text-bear tracking-wider">BEARISH</span>
    </div>
  )
  return (
    <div className="flex items-center gap-1.5">
      <Minus className="w-3.5 h-3.5 text-muted-foreground" />
      <span className="text-xs font-bold text-muted-foreground tracking-wider">NEUTRAL</span>
    </div>
  )
}

function StrengthDot({ strength }: { strength: SRLevel['strength'] }) {
  return (
    <span className={cn(
      'inline-block w-1.5 h-1.5 rounded-full flex-shrink-0',
      strength === 'STRONG' ? 'bg-primary' : strength === 'MODERATE' ? 'bg-warn' : 'bg-muted-foreground/50'
    )} />
  )
}

function LevelRow({ level, side }: { level: SRLevel; side: 'support' | 'resistance' }) {
  const isSupport = side === 'support'
  return (
    <div className="flex flex-col gap-1 py-2 border-b border-border last:border-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <StrengthDot strength={level.strength} />
          <span className={cn(
            'text-[9px] font-semibold uppercase tracking-widest',
            level.strength === 'STRONG' ? 'text-primary' : level.strength === 'MODERATE' ? 'text-warn' : 'text-muted-foreground/60'
          )}>
            {level.strength}
          </span>
          <div className="flex flex-wrap gap-0.5">
            {level.types.map((t) => (
              <span key={t} className="text-[8px] font-mono bg-surface-2 text-muted-foreground px-1 rounded">
                {t}
              </span>
            ))}
          </div>
        </div>
        <span className={cn(
          'font-mono text-sm font-semibold flex-shrink-0',
          isSupport ? 'text-bull' : 'text-bear'
        )}>
          ${fmt(level.price)}
        </span>
      </div>
      {level.note && (
        <p className="text-[10px] text-muted-foreground leading-snug">{level.note}</p>
      )}
    </div>
  )
}

export default function SRAnalysis() {
  const { activeSymbol, period, interval, setSRLevels } = useStore()
  const [data, setData] = useState<SRAnalysisResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastSymbol, setLastSymbol] = useState<string | null>(null)

  const stale = lastSymbol !== null && lastSymbol !== activeSymbol

  async function analyze() {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchSRAnalysis(activeSymbol, period, interval)
      setData(result)
      setLastSymbol(activeSymbol)
      setSRLevels(result)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Analysis failed'
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(detail ?? msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col p-4 gap-4 border-t border-border">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">AI Support & Resistance</span>
          {stale && (
            <Badge variant="bear" className="text-[9px]">stale — switch detected</Badge>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-xs"
          onClick={analyze}
          disabled={loading}
        >
          {loading
            ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" /> Analyzing…</>
            : <><Layers className="w-3.5 h-3.5" /> {data ? 'Re-analyze' : `S/R for ${activeSymbol}`}</>
          }
        </Button>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 p-3 rounded bg-bear/10 border border-bear/30">
          <AlertCircle className="w-4 h-4 text-bear flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-bear">Analysis failed</p>
            <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
            {(error.includes('API_KEY') || error.includes('Invalid')) && (
              <p className="text-xs text-muted-foreground mt-1">
                Set <code className="font-mono bg-surface-2 px-1 rounded">ANTHROPIC_API_KEY</code> in your backend environment.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
          <Layers className="w-7 h-7 text-primary animate-pulse" />
          <p className="text-sm text-muted-foreground">Scanning S/R levels for {activeSymbol}…</p>
          <p className="text-[11px] text-muted-foreground/60">This takes 10–20 seconds</p>
        </div>
      )}

      {/* Results */}
      {!loading && data && (
        <>
          {/* Bias + observation */}
          <div className="bg-surface-1 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between mb-2">
              <BiasBadge bias={data.bias} />
              <span className="text-[10px] text-muted-foreground font-mono">${fmt(data.current_price)}</span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">{data.key_observation}</p>
          </div>

          {/* Resistance */}
          {data.resistance_levels.length > 0 && (
            <div className="bg-surface-1 rounded-lg border border-bear/20 p-3">
              <p className="text-[10px] uppercase tracking-widest text-bear mb-1">Resistance</p>
              {data.resistance_levels.map((level, i) => (
                <LevelRow key={i} level={level} side="resistance" />
              ))}
            </div>
          )}

          {/* Support */}
          {data.support_levels.length > 0 && (
            <div className="bg-surface-1 rounded-lg border border-bull/20 p-3">
              <p className="text-[10px] uppercase tracking-widest text-bull mb-1">Support</p>
              {data.support_levels.map((level, i) => (
                <LevelRow key={i} level={level} side="support" />
              ))}
            </div>
          )}

          {/* Chart lines indicator */}
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/50">
            <Layers className="w-3 h-3" />
            Levels drawn on chart — switch to Chart tab to view
          </div>

          <p className="text-[10px] text-muted-foreground/50 text-center">
            Generated {new Date(data.generated_at * 1000).toLocaleTimeString()} · Cached 10 min · Not financial advice
          </p>
        </>
      )}

      {/* Empty state */}
      {!loading && !data && !error && (
        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <Layers className="w-9 h-9 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">AI-powered S/R detection</p>
          <p className="text-xs text-muted-foreground/60 max-w-xs">
            Combines pivot points, swing highs/lows, volume profile, and EMAs — synthesized by Claude into ranked levels drawn on the chart.
          </p>
        </div>
      )}
    </div>
  )
}
