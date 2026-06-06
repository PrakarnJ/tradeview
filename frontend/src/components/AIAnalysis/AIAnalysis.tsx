import { useState } from 'react'
import { Sparkles, TrendingUp, TrendingDown, Minus, RefreshCw, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { fetchAIAnalysis, type AIAnalysisResponse, type AIAnalysisResult } from '@/api/market'
import { useStore } from '@/store'
import { cn } from '@/lib/utils'

function fmt(n: number) {
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 1) return n.toFixed(2)
  return n.toFixed(4)
}

function RecommendationBadge({ rec }: { rec: AIAnalysisResult['recommendation'] }) {
  if (rec === 'BUY') return (
    <div className="flex items-center gap-2">
      <TrendingUp className="w-6 h-6 text-bull" />
      <span className="text-2xl font-black text-bull tracking-wider">BUY</span>
    </div>
  )
  if (rec === 'SELL') return (
    <div className="flex items-center gap-2">
      <TrendingDown className="w-6 h-6 text-bear" />
      <span className="text-2xl font-black text-bear tracking-wider">SELL</span>
    </div>
  )
  return (
    <div className="flex items-center gap-2">
      <Minus className="w-6 h-6 text-muted-foreground" />
      <span className="text-2xl font-black text-muted-foreground tracking-wider">HOLD</span>
    </div>
  )
}

function ConfidenceDots({ confidence }: { confidence: AIAnalysisResult['confidence'] }) {
  const levels = { HIGH: 3, MEDIUM: 2, LOW: 1 }
  const filled = levels[confidence]
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className={cn(
            'w-2 h-2 rounded-full',
            i <= filled
              ? confidence === 'HIGH' ? 'bg-bull' : confidence === 'MEDIUM' ? 'bg-warn' : 'bg-muted-foreground'
              : 'bg-surface-3'
          )}
        />
      ))}
      <span className="text-[10px] text-muted-foreground ml-1 uppercase tracking-widest">{confidence}</span>
    </div>
  )
}

function PriceRow({ label, value, color }: { label: string; value: number | null; color?: string }) {
  if (value == null) return null
  return (
    <div className="flex items-center justify-between py-2 border-b border-border last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn('font-mono text-sm font-semibold', color ?? 'text-foreground')}>${fmt(value)}</span>
    </div>
  )
}

export default function AIAnalysis() {
  const { activeSymbol, period, interval } = useStore()
  const [data, setData] = useState<AIAnalysisResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastSymbol, setLastSymbol] = useState<string | null>(null)

  const stale = lastSymbol !== null && lastSymbol !== activeSymbol

  async function analyze() {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAIAnalysis(activeSymbol, period, interval)
      setData(result)
      setLastSymbol(activeSymbol)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Analysis failed'
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setError(detail ?? msg)
    } finally {
      setLoading(false)
    }
  }

  const a = data?.analysis

  return (
    <div className="flex flex-col h-full overflow-y-auto p-4 gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">AI Technical Analysis</span>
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
            : <><Sparkles className="w-3.5 h-3.5" /> {data ? 'Re-analyze' : `Analyze ${activeSymbol}`}</>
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
            {error.includes('API_KEY') || error.includes('Invalid') ? (
              <p className="text-xs text-muted-foreground mt-1">
                Set <code className="font-mono bg-surface-2 px-1 rounded">ANTHROPIC_API_KEY</code> in your backend environment.
              </p>
            ) : null}
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <Sparkles className="w-8 h-8 text-primary animate-pulse" />
          <p className="text-sm text-muted-foreground">Claude is analyzing {activeSymbol}…</p>
          <p className="text-[11px] text-muted-foreground/60">This takes 10–20 seconds</p>
        </div>
      )}

      {/* Result */}
      {!loading && a && data && (
        <>
          {/* Recommendation card */}
          <div className="bg-surface-1 rounded-lg border border-border p-4">
            <div className="flex items-center justify-between mb-3">
              <RecommendationBadge rec={a.recommendation} />
              <div className="flex flex-col items-end gap-1">
                <ConfidenceDots confidence={a.confidence} />
                {a.risk_reward != null && (
                  <span className="text-[10px] text-muted-foreground">R/R: {a.risk_reward.toFixed(1)}x</span>
                )}
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">{a.rationale}</p>
          </div>

          {/* Price targets */}
          <div className="bg-surface-1 rounded-lg border border-border p-3">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Price Targets</p>
            <PriceRow label="Current Price" value={data.current_price} />
            {a.buy_target != null && (
              <PriceRow label="Entry / Buy Target" value={a.buy_target} color="text-bull" />
            )}
            <PriceRow
              label={a.recommendation === 'BUY' ? 'Take Profit' : 'Sell Target'}
              value={a.sell_target}
              color={a.recommendation === 'SELL' ? 'text-bear' : 'text-bull'}
            />
            <PriceRow label="Stop Loss" value={a.stop_loss} color="text-bear" />
          </div>

          {/* Key signals */}
          {a.signals.length > 0 && (
            <div className="bg-surface-1 rounded-lg border border-border p-3">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Key Signals</p>
              <div className="flex flex-col gap-1.5">
                {a.signals.map((signal, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className={cn(
                      'w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0',
                      a.recommendation === 'BUY' ? 'bg-bull' : a.recommendation === 'SELL' ? 'bg-bear' : 'bg-muted-foreground'
                    )} />
                    <span className="text-xs text-foreground/80">{signal}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer */}
          <p className="text-[10px] text-muted-foreground/50 text-center">
            Generated {new Date(data.generated_at * 1000).toLocaleTimeString()} · Cached 5 min · Not financial advice
          </p>
        </>
      )}

      {/* Empty state */}
      {!loading && !a && !error && (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <Sparkles className="w-10 h-10 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">AI-powered buy/sell analysis</p>
          <p className="text-xs text-muted-foreground/60 max-w-xs">
            Uses RSI, MACD, Bollinger Bands, and moving averages to suggest entry/exit prices powered by Claude.
          </p>
        </div>
      )}
    </div>
  )
}
