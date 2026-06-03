import { useEffect, useState, useMemo } from 'react'
import { ArrowUpDown, ArrowUp, ArrowDown, SlidersHorizontal } from 'lucide-react'
import { Sheet, SheetContent, SheetHeader } from '@/components/ui/sheet'
import { fetchScreener, fetchTvRatings, type ScreenerRow, type TvRating, type TvRatingsResponse } from '@/api/market'
import { useStore } from '@/store'
import { cn } from '@/lib/utils'

type SortKey = keyof ScreenerRow | 'tv_rating'
type Filter = 'all' | 'gainers' | 'losers'

const RATING_ORDER: Record<string, number> = {
  STRONG_BUY: 2, BUY: 1, NEUTRAL: 0, SELL: -1, STRONG_SELL: -2,
}

function RatingBadge({ rating }: { rating: TvRating | undefined }) {
  if (!rating) return <span className="text-muted-foreground/40 font-mono">···</span>
  const styles: Record<string, string> = {
    STRONG_BUY:  'bg-bull/20 text-bull border border-bull/30',
    BUY:         'bg-bull/10 text-bull/80 border border-bull/20',
    NEUTRAL:     'bg-surface-3 text-muted-foreground border border-border',
    SELL:        'bg-bear/10 text-bear/80 border border-bear/20',
    STRONG_SELL: 'bg-bear/20 text-bear border border-bear/30',
  }
  const labels: Record<string, string> = {
    STRONG_BUY: 'S.BUY', BUY: 'BUY', NEUTRAL: 'NEUT', SELL: 'SELL', STRONG_SELL: 'S.SELL',
  }
  return (
    <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide whitespace-nowrap', styles[rating.rating])}>
      {labels[rating.rating]}
    </span>
  )
}

function SortIcon({ active, asc }: { active: boolean; asc: boolean }) {
  if (!active) return <ArrowUpDown className="w-3 h-3 opacity-30" />
  return asc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
}

function fmtPrice(n: number) {
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return n.toFixed(2)
}

function fmtVol(n: number) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K'
  return String(n)
}

interface ScreenerProps {
  open: boolean
  onClose: () => void
}

export default function Screener({ open, onClose }: ScreenerProps) {
  const { watchlist, setSymbol } = useStore()
  const [rows, setRows] = useState<ScreenerRow[]>([])
  const [loading, setLoading] = useState(false)
  const [tvRatings, setTvRatings] = useState<Record<string, TvRating>>({})
  const [tvLoading, setTvLoading] = useState(false)
  const [tvRateLimited, setTvRateLimited] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('change_pct')
  const [sortAsc, setSortAsc] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    if (!open) return
    setLoading(true)
    setTvRatings({})
    fetchScreener(watchlist)
      .then(setRows)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [open, watchlist])

  // Fetch TV ratings after main data loads, for first 50 symbols
  useEffect(() => {
    if (!open || !rows.length) return
    setTvLoading(true)
    const symbols = rows.slice(0, 50).map((r) => r.symbol)
    fetchTvRatings(symbols)
      .then((res: TvRatingsResponse) => {
        setTvRatings((prev) => ({ ...prev, ...res.ratings }))
        setTvRateLimited(res.rate_limited)
      })
      .catch(() => {})
      .finally(() => setTvLoading(false))
  }, [open, rows])

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((a) => !a)
    else { setSortKey(key); setSortAsc(key === 'symbol') }
  }

  const displayed = useMemo(() => {
    let r = [...rows]
    if (filter === 'gainers') r = r.filter((x) => x.change_pct > 0)
    if (filter === 'losers')  r = r.filter((x) => x.change_pct < 0)
    return r.sort((a, b) => {
      if (sortKey === 'tv_rating') {
        const av = RATING_ORDER[tvRatings[a.symbol]?.rating ?? 'NEUTRAL'] ?? 0
        const bv = RATING_ORDER[tvRatings[b.symbol]?.rating ?? 'NEUTRAL'] ?? 0
        return sortAsc ? av - bv : bv - av
      }
      const av = a[sortKey as keyof ScreenerRow] as number | string
      const bv = b[sortKey as keyof ScreenerRow] as number | string
      const cmp = typeof av === 'string' ? av.localeCompare(bv as string) : (av as number) - (bv as number)
      return sortAsc ? cmp : -cmp
    })
  }, [rows, sortKey, sortAsc, filter, tvRatings])

  function selectSymbol(symbol: string) {
    setSymbol(symbol)
    onClose()
  }

  const FILTERS: { key: Filter; label: string }[] = [
    { key: 'all',     label: 'All' },
    { key: 'gainers', label: 'Gainers' },
    { key: 'losers',  label: 'Losers' },
  ]

  const COL: { key: SortKey; label: string; align: 'left' | 'right' }[] = [
    { key: 'symbol',     label: 'Symbol',    align: 'left' },
    { key: 'close',      label: 'Price',     align: 'right' },
    { key: 'change_pct', label: 'Chg %',     align: 'right' },
    { key: 'change',     label: 'Chg $',     align: 'right' },
    { key: 'volume',     label: 'Volume',    align: 'right' },
    { key: 'tv_rating',  label: 'TV Rating', align: 'right' },
  ]

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-[600px] sm:w-[660px] flex flex-col p-0">
        <SheetHeader className="px-4 py-3 border-b border-border flex-shrink-0">
          <SlidersHorizontal className="w-4 h-4 text-primary" />
          <span className="font-semibold text-sm">Screener</span>
          {tvLoading && (
            <span className="text-[10px] text-muted-foreground animate-pulse ml-2">Loading TV ratings…</span>
          )}
          {!tvLoading && tvRateLimited && (
            <span className="text-[10px] text-amber-500/70 ml-2" title="TradingView rate limit active — ratings unavailable temporarily">TV rate limited</span>
          )}
          <span className="text-[10px] text-muted-foreground ml-auto">{rows.length} symbols</span>
        </SheetHeader>

        {/* Filter pills */}
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-border flex-shrink-0">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={cn(
                'px-3 py-1 rounded-full text-[11px] font-medium transition-colors',
                filter === key
                  ? 'bg-primary text-white'
                  : 'bg-surface-2 text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
          <span className="text-[10px] text-muted-foreground ml-auto">{displayed.length} shown</span>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col divide-y divide-border animate-pulse">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-2.5">
                  <div className="h-3 w-14 rounded bg-surface-3" />
                  <div className="h-3 w-16 rounded bg-surface-2 ml-auto" />
                  <div className="h-3 w-14 rounded bg-surface-2" />
                </div>
              ))}
            </div>
          ) : (
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-surface-1 border-b border-border z-10">
                <tr>
                  {COL.map(({ key, label, align }) => (
                    <th
                      key={key}
                      onClick={() => toggleSort(key)}
                      className={cn(
                        'px-4 py-2 font-medium text-muted-foreground cursor-pointer hover:text-foreground select-none',
                        align === 'right' ? 'text-right' : 'text-left'
                      )}
                    >
                      <span className="inline-flex items-center gap-1">
                        {align === 'right' && <SortIcon active={sortKey === key} asc={sortAsc} />}
                        {label}
                        {align === 'left' && <SortIcon active={sortKey === key} asc={sortAsc} />}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {displayed.map((row) => {
                  const bull = row.change_pct >= 0
                  return (
                    <tr
                      key={row.symbol}
                      onClick={() => selectSymbol(row.symbol)}
                      className="hover:bg-surface-2 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5 font-bold text-foreground tracking-wide">{row.symbol}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-foreground">{fmtPrice(row.close)}</td>
                      <td className={cn('px-4 py-2.5 text-right font-mono font-semibold', bull ? 'text-bull' : 'text-bear')}>
                        {bull ? '+' : ''}{row.change_pct.toFixed(2)}%
                      </td>
                      <td className={cn('px-4 py-2.5 text-right font-mono', bull ? 'text-bull' : 'text-bear')}>
                        {bull ? '+' : ''}{row.change.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-muted-foreground">{fmtVol(row.volume)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <RatingBadge rating={tvRatings[row.symbol]} />
                      </td>
                    </tr>
                  )
                })}
                {!loading && displayed.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No results</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
