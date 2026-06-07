import { useState, useEffect, useCallback } from 'react'
import { Plus, Trash2, TrendingUp, RefreshCw, X } from 'lucide-react'
import { fetchQuote, type Quote } from '@/api/market'
import { useStore, type Position } from '@/store'
import { cn } from '@/lib/utils'

interface PortfolioPanelProps {
  onNavigate: (symbol: string) => void
}

function fmt(n: number, decimals = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

function fmtPct(n: number): string {
  return (n >= 0 ? '+' : '') + fmt(n) + '%'
}

function fmtMoney(n: number): string {
  return (n >= 0 ? '+$' : '-$') + fmt(Math.abs(n))
}

function today(): string {
  return new Date().toISOString().split('T')[0]
}

function SummaryCard({ label, value, sub, positive }: { label: string; value: string; sub?: string; positive?: boolean | null }) {
  return (
    <div className="bg-surface-1 px-4 py-3 flex flex-col gap-0.5">
      <p className="text-[9px] uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className={cn(
        'text-base font-mono font-semibold leading-tight',
        positive === true && 'text-bull',
        positive === false && 'text-bear',
        positive === null && 'text-foreground',
      )}>
        {value}
      </p>
      {sub && <p className="text-[10px] text-muted-foreground font-mono">{sub}</p>}
    </div>
  )
}

type RowData = Position & {
  price: number | null
  invested: number
  mktValue: number | null
  pnl: number | null
  pnlPct: number | null
  dayChgPct: number | null
}

export default function PortfolioPanel({ onNavigate }: PortfolioPanelProps) {
  const { positions, addPosition, removePosition } = useStore()
  const [quotes, setQuotes] = useState<Record<string, Quote | null>>({})
  const [refreshing, setRefreshing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [formSymbol, setFormSymbol] = useState('')
  const [formQty, setFormQty] = useState('')
  const [formCost, setFormCost] = useState('')
  const [formDate, setFormDate] = useState(today())
  const [formError, setFormError] = useState('')

  const loadQuotes = useCallback(async () => {
    const symbols = [...new Set(positions.map((p) => p.symbol))]
    if (!symbols.length) { setQuotes({}); return }
    const settled = await Promise.allSettled(
      symbols.map((s) => fetchQuote(s).then((q) => ({ s, q })))
    )
    const result: Record<string, Quote | null> = {}
    settled.forEach((r) => {
      if (r.status === 'fulfilled') result[r.value.s] = r.value.q
    })
    setQuotes(result)
  }, [positions])

  useEffect(() => {
    loadQuotes()
    const timer = setInterval(loadQuotes, 30000)
    return () => clearInterval(timer)
  }, [loadQuotes])

  const rows: RowData[] = positions.map((p) => {
    const q = quotes[p.symbol]
    const price = q?.close ?? null
    const invested = p.avgCost * p.qty
    const mktValue = price !== null ? price * p.qty : null
    const pnl = mktValue !== null ? mktValue - invested : null
    const pnlPct = pnl !== null && invested > 0 ? (pnl / invested) * 100 : null
    const dayChgPct = q?.change_pct ?? null
    return { ...p, price, invested, mktValue, pnl, pnlPct, dayChgPct }
  })

  const totalInvested = rows.reduce((sum, r) => sum + r.invested, 0)
  const rowsWithQuotes = rows.filter((r) => r.mktValue !== null)
  const partialMktValue = rowsWithQuotes.reduce((sum, r) => sum + r.mktValue!, 0)
  const allQuotesLoaded = rows.length > 0 && rows.every((r) => r.mktValue !== null)
  const totalPnl = allQuotesLoaded ? partialMktValue - totalInvested : null
  const totalPnlPct = totalPnl !== null && totalInvested > 0 ? (totalPnl / totalInvested) * 100 : null
  const dayPnl = rowsWithQuotes.reduce((sum, r) => {
    if (r.dayChgPct === null || r.mktValue === null) return sum
    return sum + r.mktValue * (r.dayChgPct / 100) / (1 + r.dayChgPct / 100)
  }, 0)

  function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    const sym = formSymbol.trim().toUpperCase()
    const qty = parseFloat(formQty)
    const cost = parseFloat(formCost)
    if (!sym) { setFormError('Symbol required'); return }
    if (isNaN(qty) || qty <= 0) { setFormError('Qty must be > 0'); return }
    if (isNaN(cost) || cost <= 0) { setFormError('Cost must be > 0'); return }
    addPosition(sym, qty, cost, formDate)
    setFormSymbol('')
    setFormQty('')
    setFormCost('')
    setFormDate(today())
    setFormError('')
    setShowForm(false)
  }

  if (positions.length === 0 && !showForm) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-sm text-muted-foreground">
        <TrendingUp className="w-10 h-10 text-muted-foreground/20" />
        <div className="text-center">
          <p className="font-medium text-foreground">No positions yet</p>
          <p className="text-xs mt-1">Track your paper trades and monitor P&amp;L in real time</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 px-4 py-2 rounded border border-border hover:border-primary hover:text-primary text-sm transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Position
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Summary bar */}
      <div className="grid grid-cols-4 gap-px bg-border border-b border-border flex-shrink-0">
        <SummaryCard
          label="Invested"
          value={`$${fmt(totalInvested)}`}
          positive={null}
        />
        <SummaryCard
          label="Market Value"
          value={allQuotesLoaded ? `$${fmt(partialMktValue)}` : rowsWithQuotes.length > 0 ? `~$${fmt(partialMktValue)}` : '—'}
          positive={null}
        />
        <SummaryCard
          label="Total P&L"
          value={totalPnl !== null ? fmtMoney(totalPnl) : '—'}
          sub={totalPnlPct !== null ? fmtPct(totalPnlPct) : undefined}
          positive={totalPnl !== null ? totalPnl >= 0 : null}
        />
        <SummaryCard
          label="Day P&L"
          value={rowsWithQuotes.length > 0 ? fmtMoney(dayPnl) : '—'}
          positive={rowsWithQuotes.length > 0 ? dayPnl >= 0 : null}
        />
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border flex-shrink-0">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
          {positions.length} position{positions.length !== 1 ? 's' : ''}
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={async () => { setRefreshing(true); await loadQuotes(); setRefreshing(false) }}
            title="Refresh prices"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', refreshing && 'animate-spin')} />
          </button>
          <button
            onClick={() => { setShowForm((v) => !v); setFormError('') }}
            className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium"
          >
            {showForm ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            {showForm ? 'Cancel' : 'Add'}
          </button>
        </div>
      </div>

      {/* Add position form */}
      {showForm && (
        <form
          onSubmit={handleAdd}
          className="flex items-end gap-2 px-4 py-3 bg-surface-2 border-b border-border flex-shrink-0 flex-wrap"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[9px] uppercase tracking-widest text-muted-foreground">Symbol</label>
            <input
              type="text"
              placeholder="AAPL"
              value={formSymbol}
              onChange={(e) => setFormSymbol(e.target.value.toUpperCase())}
              className="w-20 bg-surface-3 border border-border rounded px-2 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-primary"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[9px] uppercase tracking-widest text-muted-foreground">Qty (shares)</label>
            <input
              type="number"
              placeholder="100"
              min="0.0001"
              step="any"
              value={formQty}
              onChange={(e) => setFormQty(e.target.value)}
              className="w-24 bg-surface-3 border border-border rounded px-2 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[9px] uppercase tracking-widest text-muted-foreground">Avg Cost ($)</label>
            <input
              type="number"
              placeholder="150.00"
              min="0.0001"
              step="any"
              value={formCost}
              onChange={(e) => setFormCost(e.target.value)}
              className="w-28 bg-surface-3 border border-border rounded px-2 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[9px] uppercase tracking-widest text-muted-foreground">Date</label>
            <input
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="w-36 bg-surface-3 border border-border rounded px-2 py-1 text-xs font-mono text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div className="flex flex-col gap-1 justify-end">
            {formError && <p className="text-[10px] text-bear">{formError}</p>}
            <button
              type="submit"
              className="px-3 py-1 rounded bg-primary text-white text-xs font-medium hover:bg-primary/90 transition-colors"
            >
              Add
            </button>
          </div>
        </form>
      )}

      {/* Table */}
      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-[11px]">
          <thead className="sticky top-0 bg-surface-1 z-10">
            <tr className="text-[9px] uppercase tracking-widest text-muted-foreground border-b border-border">
              <th className="text-left px-4 py-2 font-medium">Symbol</th>
              <th className="text-right px-3 py-2 font-medium">Qty</th>
              <th className="text-right px-3 py-2 font-medium">Avg Cost</th>
              <th className="text-right px-3 py-2 font-medium">Price</th>
              <th className="text-right px-3 py-2 font-medium">Mkt Value</th>
              <th className="text-right px-3 py-2 font-medium">P&amp;L</th>
              <th className="text-right px-3 py-2 font-medium">P&amp;L %</th>
              <th className="text-right px-3 py-2 font-medium">Day %</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => onNavigate(row.symbol)}
                className="hover:bg-surface-2 cursor-pointer transition-colors group"
              >
                <td className="px-4 py-2.5">
                  <span className="font-mono font-semibold text-foreground group-hover:text-primary transition-colors">
                    {row.symbol}
                  </span>
                  <span className="block text-[9px] text-muted-foreground font-mono">{row.date}</span>
                </td>
                <td className="text-right px-3 py-2.5 font-mono text-muted-foreground">
                  {fmt(row.qty, row.qty % 1 === 0 ? 0 : 4)}
                </td>
                <td className="text-right px-3 py-2.5 font-mono text-muted-foreground">
                  ${fmt(row.avgCost)}
                </td>
                <td className="text-right px-3 py-2.5 font-mono text-foreground">
                  {row.price !== null ? `$${fmt(row.price)}` : '—'}
                </td>
                <td className="text-right px-3 py-2.5 font-mono text-foreground">
                  {row.mktValue !== null ? `$${fmt(row.mktValue)}` : '—'}
                </td>
                <td className={cn(
                  'text-right px-3 py-2.5 font-mono font-medium',
                  row.pnl === null ? 'text-muted-foreground' : row.pnl >= 0 ? 'text-bull' : 'text-bear'
                )}>
                  {row.pnl !== null ? fmtMoney(row.pnl) : '—'}
                </td>
                <td className={cn(
                  'text-right px-3 py-2.5 font-mono',
                  row.pnlPct === null ? 'text-muted-foreground' : row.pnlPct >= 0 ? 'text-bull' : 'text-bear'
                )}>
                  {row.pnlPct !== null ? fmtPct(row.pnlPct) : '—'}
                </td>
                <td className={cn(
                  'text-right px-3 py-2.5 font-mono',
                  row.dayChgPct === null ? 'text-muted-foreground' : row.dayChgPct >= 0 ? 'text-bull' : 'text-bear'
                )}>
                  {row.dayChgPct !== null ? fmtPct(row.dayChgPct) : '—'}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    onClick={(e) => { e.stopPropagation(); removePosition(row.id) }}
                    className="text-muted-foreground hover:text-bear transition-colors opacity-0 group-hover:opacity-100"
                    title="Remove position"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
