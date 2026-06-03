import { useEffect, useState, useCallback } from 'react'
import { ExternalLink, Building2, Users, RefreshCw, CalendarClock } from 'lucide-react'
import { fetchFundamentals, fetchEarnings, type Fundamentals, type Earnings } from '@/api/market'
import { useStore } from '@/store'
import { cn } from '@/lib/utils'

// ── formatters ────────────────────────────────────────────────────────────────

function fmtLargeNum(n: number | null): string {
  if (n == null) return 'N/A'
  const abs = Math.abs(n)
  if (abs >= 1e12) return `$${(n / 1e12).toFixed(2)}T`
  if (abs >= 1e9)  return `$${(n / 1e9).toFixed(2)}B`
  if (abs >= 1e6)  return `$${(n / 1e6).toFixed(2)}M`
  return `$${n.toLocaleString()}`
}

function fmtNum(n: number | null, decimals = 2): string {
  if (n == null) return 'N/A'
  return n.toFixed(decimals)
}

function fmtPct(n: number | null): string {
  if (n == null) return 'N/A'
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`
}

function fmtVol(n: number | null): string {
  if (n == null) return 'N/A'
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`
  return n.toString()
}

// ── sub-components ────────────────────────────────────────────────────────────

function MetricRow({
  label,
  value,
  color,
}: {
  label: string
  value: string
  color?: 'green' | 'red' | 'neutral'
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-border/40 last:border-0">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span
        className={cn(
          'text-[11px] font-mono font-medium',
          color === 'green' && 'text-bull',
          color === 'red'   && 'text-bear',
          (!color || color === 'neutral') && 'text-foreground'
        )}
      >
        {value}
      </span>
    </div>
  )
}

function pctColor(v: number | null): 'green' | 'red' | 'neutral' {
  if (v == null) return 'neutral'
  return v >= 0 ? 'green' : 'red'
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-surface-2 rounded-lg p-3 flex flex-col gap-0">
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold mb-2">
        {title}
      </p>
      {children}
    </div>
  )
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-3 p-4 animate-pulse">
      <div className="h-4 w-48 rounded bg-surface-3" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-surface-2 rounded-lg p-3 h-40" />
        ))}
      </div>
    </div>
  )
}

// ── main component ────────────────────────────────────────────────────────────

function fmtEarningsDate(iso: string | null): string {
  if (!iso) return 'N/A'
  try {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch { return iso }
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null
  try {
    const diff = new Date(iso).getTime() - Date.now()
    return Math.ceil(diff / 86400000)
  } catch { return null }
}

function EarningsBanner({ earnings }: { earnings: Earnings | null }) {
  if (!earnings?.earnings_date) return null
  const days = daysUntil(earnings.earnings_date)
  const soon = days !== null && days >= 0 && days <= 30

  return (
    <div className={cn(
      'flex items-center gap-3 px-3 py-2 rounded-lg border text-[11px]',
      soon ? 'bg-warn/10 border-warn/30 text-warn' : 'bg-surface-2 border-border text-muted-foreground'
    )}>
      <CalendarClock className="w-3.5 h-3.5 flex-shrink-0" />
      <div className="flex items-center gap-4 flex-wrap">
        <span>
          <span className="font-semibold">Earnings:</span>{' '}
          {fmtEarningsDate(earnings.earnings_date)}
          {days !== null && days >= 0 && (
            <span className="ml-1 font-mono">({days === 0 ? 'today' : `in ${days}d`})</span>
          )}
        </span>
        {earnings.eps_estimate !== null && (
          <span>EPS est. <span className="font-mono font-semibold">${earnings.eps_estimate.toFixed(2)}</span>
            {earnings.eps_low !== null && earnings.eps_high !== null &&
              <span className="text-muted-foreground"> ({earnings.eps_low.toFixed(2)}–{earnings.eps_high.toFixed(2)})</span>
            }
          </span>
        )}
        {earnings.revenue_estimate !== null && (
          <span>Rev. est. <span className="font-mono font-semibold">{fmtLargeNum(earnings.revenue_estimate)}</span></span>
        )}
      </div>
    </div>
  )
}

export default function FundamentalsPanel() {
  const { activeSymbol } = useStore()
  const [data, setData] = useState<Fundamentals | null>(null)
  const [earnings, setEarnings] = useState<Earnings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  const retry = useCallback(() => setRetryKey((k) => k + 1), [])

  useEffect(() => {
    setLoading(true)
    setError(null)
    setData(null)
    setEarnings(null)
    Promise.all([
      fetchFundamentals(activeSymbol),
      fetchEarnings(activeSymbol).catch(() => null),
    ])
      .then(([fundamentals, earningsData]) => { setData(fundamentals); setEarnings(earningsData) })
      .catch((e) => setError(e?.response?.data?.detail ?? 'Failed to load fundamentals'))
      .finally(() => setLoading(false))
  }, [activeSymbol, retryKey])

  if (loading) return <Skeleton />

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-sm text-muted-foreground p-8">
        <span>{error ?? 'No data available'}</span>
        <button
          onClick={retry}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs border border-border hover:border-primary hover:text-primary transition-colors"
        >
          <RefreshCw className="w-3 h-3" /> Retry
        </button>
      </div>
    )
  }

  const { valuation: v, profitability: p, growth: g, health: h, market: m } = data

  return (
    <div className="flex flex-col gap-3 p-4 overflow-y-auto h-full">

      {/* Earnings banner */}
      <EarningsBanner earnings={earnings} />

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-foreground">{data.name ?? activeSymbol}</span>
            {data.website && (
              <a href={data.website} target="_blank" rel="noreferrer"
                className="text-muted-foreground hover:text-primary transition-colors">
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
            {data.sector && (
              <span className="flex items-center gap-1">
                <Building2 className="w-3 h-3" />{data.sector}
              </span>
            )}
            {data.industry && <span>{data.industry}</span>}
            {data.employees && (
              <span className="flex items-center gap-1">
                <Users className="w-3 h-3" />{fmtVol(data.employees)} employees
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Description */}
      {data.description && (
        <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-3">
          {data.description}
        </p>
      )}

      {/* Metric grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">

        <Section title="Valuation">
          <MetricRow label="Market Cap"    value={fmtLargeNum(v.market_cap)} />
          <MetricRow label="P/E (TTM)"     value={fmtNum(v.trailing_pe)} />
          <MetricRow label="Forward P/E"   value={fmtNum(v.forward_pe)} />
          <MetricRow label="PEG Ratio"     value={fmtNum(v.peg_ratio)} />
          <MetricRow label="P/S"           value={fmtNum(v.price_to_sales)} />
          <MetricRow label="P/B"           value={fmtNum(v.price_to_book)} />
          <MetricRow label="EV/EBITDA"     value={fmtNum(v.ev_to_ebitda)} />
          <MetricRow label="Ent. Value"    value={fmtLargeNum(v.enterprise_value)} />
        </Section>

        <Section title="Profitability">
          <MetricRow label="Gross Margin"  value={fmtPct(p.gross_margin)}     color={pctColor(p.gross_margin)} />
          <MetricRow label="Op. Margin"    value={fmtPct(p.operating_margin)}  color={pctColor(p.operating_margin)} />
          <MetricRow label="Net Margin"    value={fmtPct(p.net_margin)}        color={pctColor(p.net_margin)} />
          <MetricRow label="ROE"           value={fmtPct(p.roe)}              color={pctColor(p.roe)} />
          <MetricRow label="ROA"           value={fmtPct(p.roa)}              color={pctColor(p.roa)} />
          <MetricRow label="EPS (TTM)"     value={fmtNum(p.eps_ttm)}          color={p.eps_ttm != null ? (p.eps_ttm >= 0 ? 'green' : 'red') : 'neutral'} />
          <MetricRow label="EPS (Fwd)"     value={fmtNum(p.eps_forward)}      color={p.eps_forward != null ? (p.eps_forward >= 0 ? 'green' : 'red') : 'neutral'} />
        </Section>

        <Section title="Growth">
          <MetricRow label="Revenue YoY"   value={fmtPct(g.revenue_growth_yoy)}        color={pctColor(g.revenue_growth_yoy)} />
          <MetricRow label="Earnings YoY"  value={fmtPct(g.earnings_growth_yoy)}       color={pctColor(g.earnings_growth_yoy)} />
          <MetricRow label="EPS Qtr YoY"   value={fmtPct(g.earnings_quarterly_growth)} color={pctColor(g.earnings_quarterly_growth)} />
          <div className="mt-2 border-t border-border/40 pt-2">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold mb-2">Market</p>
          </div>
          <MetricRow label="Beta"          value={fmtNum(m.beta)} />
          <MetricRow label="52W High"      value={`$${fmtNum(m.fifty_two_week_high)}`} />
          <MetricRow label="52W Low"       value={`$${fmtNum(m.fifty_two_week_low)}`} />
          <MetricRow label="Avg Volume"    value={fmtVol(m.avg_volume)} />
          <MetricRow label="Div. Yield"    value={fmtPct(m.dividend_yield)} color={m.dividend_yield != null && m.dividend_yield > 0 ? 'green' : 'neutral'} />
        </Section>

        <Section title="Financial Health">
          <MetricRow label="Total Cash"    value={fmtLargeNum(h.total_cash)}    color="green" />
          <MetricRow label="Total Debt"    value={fmtLargeNum(h.total_debt)}    color={h.total_debt != null && h.total_debt > 0 ? 'red' : 'neutral'} />
          <MetricRow label="Free CF"       value={fmtLargeNum(h.free_cash_flow)} color={h.free_cash_flow != null ? (h.free_cash_flow >= 0 ? 'green' : 'red') : 'neutral'} />
          <MetricRow label="Op. Cash Flow" value={fmtLargeNum(h.operating_cash_flow)} color={h.operating_cash_flow != null ? (h.operating_cash_flow >= 0 ? 'green' : 'red') : 'neutral'} />
          <MetricRow label="Debt/Equity"   value={fmtNum(h.debt_to_equity)} />
          <MetricRow label="Current Ratio" value={fmtNum(h.current_ratio)}  color={h.current_ratio != null ? (h.current_ratio >= 1.5 ? 'green' : h.current_ratio < 1 ? 'red' : 'neutral') : 'neutral'} />
        </Section>

      </div>
    </div>
  )
}
