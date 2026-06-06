import { useEffect, useRef, useState } from 'react'
import { Plus, X, Star } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { fetchQuote, fetchPreMarket, type Quote, type PreMarketData } from '@/api/market'
import { useStore } from '@/store'
import { getMarketStatus } from '@/lib/market'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/useToast'

const MAX_WATCHLIST = 10

const POLL_INTERVAL = 15_000

function formatPrice(n: number) {
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (n >= 1) return n.toFixed(2)
  return n.toFixed(4)
}

function formatVolume(n: number) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K'
  return n.toString()
}

interface WatchlistItemProps {
  symbol: string
  isActive: boolean
  onSelect: () => void
  onRemove: () => void
}

function WatchlistItem({ symbol, isActive, onSelect, onRemove }: WatchlistItemProps) {
  const [quote, setQuote] = useState<Quote | null>(null)
  const [preMarket, setPreMarket] = useState<PreMarketData | null>(null)
  const itemRef = useRef<HTMLDivElement>(null)

  // Initial fetch
  useEffect(() => {
    fetchQuote(symbol).then(setQuote).catch(() => {})
    fetchPreMarket(symbol).then((d) => { if (d.available) setPreMarket(d) }).catch(() => {})
  }, [symbol])

  // Poll every 15s during market hours; refresh pre-market every 60s during PRE session
  useEffect(() => {
    const id = setInterval(() => {
      if (getMarketStatus()) {
        fetchQuote(symbol).then(setQuote).catch(() => {})
      }
      fetchPreMarket(symbol).then((d) => setPreMarket(d.available ? d : null)).catch(() => {})
    }, POLL_INTERVAL)
    return () => clearInterval(id)
  }, [symbol])

  // Scroll into view when this item becomes active (e.g. keyboard nav)
  useEffect(() => {
    if (isActive) {
      itemRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [isActive])

  const changePct = quote?.change_pct ?? 0
  const isBull = changePct >= 0

  return (
    <div
      ref={itemRef}
      className={cn(
        'group flex items-center gap-2 px-3 py-2.5 cursor-pointer transition-all duration-150 relative',
        isActive
          ? 'bg-surface-3 border-l-2 border-primary'
          : 'hover:bg-surface-2 border-l-2 border-transparent'
      )}
      onClick={onSelect}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1">
          <span className="font-bold text-xs text-foreground tracking-wide truncate">{symbol}</span>
          {quote && (
            <span className={cn('font-mono text-xs', isBull ? 'text-bull' : 'text-bear')}>
              {formatPrice(quote.close)}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-1 mt-0.5">
          {quote ? (
            <Badge variant={isBull ? 'bull' : 'bear'} className="text-[9px]">
              {isBull ? '+' : ''}{changePct.toFixed(2)}%
            </Badge>
          ) : (
            <div className="h-4 w-12 rounded animate-shimmer" />
          )}
          {quote && (
            <span className="text-[9px] text-muted-foreground font-mono">
              V {formatVolume(quote.volume)}
            </span>
          )}
        </div>
        {preMarket && preMarket.price != null && (
          <div className="flex items-center justify-between gap-1 mt-0.5">
            <span className="text-[9px] font-semibold text-amber-400 uppercase tracking-widest">PRE</span>
            <span className={cn(
              'text-[9px] font-mono ml-auto',
              (preMarket.change_pct ?? 0) >= 0 ? 'text-bull' : 'text-bear'
            )}>
              {formatPrice(preMarket.price)}&nbsp;
              {(preMarket.change_pct ?? 0) >= 0 ? '+' : ''}{(preMarket.change_pct ?? 0).toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      <button
        onClick={(e) => { e.stopPropagation(); onRemove() }}
        className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 p-1 rounded hover:bg-surface-3 text-muted-foreground hover:text-bear focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        aria-label="Remove from watchlist"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  )
}

export default function Watchlist() {
  const { watchlist, activeSymbol, setSymbol, addToWatchlist, removeFromWatchlist } = useStore()

  // Keyboard navigation: ↑/↓ to move, no modifier needed
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      // Don't steal keys from inputs / search dialog
      if (document.activeElement?.tagName === 'INPUT') return
      e.preventDefault()
      const idx = watchlist.indexOf(activeSymbol)
      if (e.key === 'ArrowUp' && idx > 0) setSymbol(watchlist[idx - 1])
      if (e.key === 'ArrowDown' && idx < watchlist.length - 1) setSymbol(watchlist[idx + 1])
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [watchlist, activeSymbol, setSymbol])

  return (
    <TooltipProvider>
      <div className="flex flex-col h-full bg-surface-1 border-r border-border w-56 flex-shrink-0">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-2">
            <Star className="w-3.5 h-3.5 text-warn" />
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Watchlist ({watchlist.length}/{MAX_WATCHLIST})
            </span>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-muted-foreground hover:text-primary disabled:opacity-40"
                disabled={watchlist.length >= MAX_WATCHLIST}
                onClick={() => {
                  if (watchlist.length >= MAX_WATCHLIST) {
                    toast({ title: 'Watchlist full', description: `Maximum ${MAX_WATCHLIST} symbols allowed. Remove one first.`, variant: 'destructive' })
                    return
                  }
                  addToWatchlist(activeSymbol)
                }}
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {watchlist.length >= MAX_WATCHLIST ? `Limit reached (${MAX_WATCHLIST} max)` : `Add ${activeSymbol}`}
            </TooltipContent>
          </Tooltip>
        </div>

        {/* List */}
        <ScrollArea className="flex-1">
          {watchlist.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 px-4 text-center">
              <Star className="w-8 h-8 text-muted-foreground/30" />
              <p className="text-xs text-muted-foreground">Add symbols to watchlist</p>
            </div>
          ) : (
            watchlist.map((symbol, i) => (
              <div key={symbol}>
                <WatchlistItem
                  symbol={symbol}
                  isActive={symbol === activeSymbol}
                  onSelect={() => setSymbol(symbol)}
                  onRemove={() => removeFromWatchlist(symbol)}
                />
                {i < watchlist.length - 1 && <Separator />}
              </div>
            ))
          )}
        </ScrollArea>
      </div>
    </TooltipProvider>
  )
}
