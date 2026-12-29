import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, X, Star, Bell, BellRing, GripVertical } from 'lucide-react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { fetchPreMarketBatch, type Quote, type PreMarketData } from '@/api/market'
import { getSessionState } from '@/lib/market'
import { useStore, type Alert } from '@/store'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/useToast'

const MAX_WATCHLIST = 20
const WS_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:7000').replace(/^http/, 'ws') + '/ws/quotes'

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

async function requestNotificationPermission() {
  if (!('Notification' in window)) return
  if (Notification.permission === 'default') {
    await Notification.requestPermission()
  }
}

function fireNotification(symbol: string, alert: Alert, currentPrice: number) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  new Notification(`${symbol} Price Alert`, {
    body: `Price ${alert.direction === 'above' ? 'crossed above' : 'dropped below'} $${alert.price.toFixed(2)} — now $${formatPrice(currentPrice)}`,
    icon: '/favicon.ico',
  })
}

function checkAndFireAlerts(symbol: string, close: number) {
  const { alerts, markAlertTriggered } = useStore.getState()
  for (const alert of alerts) {
    if (alert.symbol !== symbol || alert.triggered) continue
    const hit = alert.direction === 'above' ? close >= alert.price : close <= alert.price
    if (hit) {
      markAlertTriggered(alert.id)
      fireNotification(symbol, alert, close)
    }
  }
}

// ── WebSocket hook ────────────────────────────────────────────────────────────

function useQuoteSocket(symbols: string[]): { quotes: Record<string, Quote>; connected: boolean; stale: boolean } {
  const [quotes, setQuotes] = useState<Record<string, Quote>>({})
  const [connected, setConnected] = useState(false)
  const [stale, setStale] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const symbolsRef = useRef(symbols)

  // Push a new subscription whenever the symbol list changes
  useEffect(() => {
    symbolsRef.current = symbols
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'subscribe', symbols }))
    }
  }, [symbols])

  useEffect(() => {
    let destroyed = false
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined

    function connect() {
      if (destroyed) return
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => {
        setConnected(true)
        ws.send(JSON.stringify({ type: 'subscribe', symbols: symbolsRef.current }))
      }

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string)
          if (msg.type === 'quotes') {
            const batch = msg.data as Record<string, Quote>
            setStale(false)
            setQuotes((prev) => ({ ...prev, ...batch }))
            for (const [sym, q] of Object.entries(batch)) {
              checkAndFireAlerts(sym, q.close)
            }
          } else if (msg.type === 'stale') {
            setStale(true)
          }
        } catch {}
      }

      ws.onerror = () => {}

      ws.onclose = () => {
        setConnected(false)
        wsRef.current = null
        if (!destroyed) {
          reconnectTimer = setTimeout(connect, 5000)
        }
      }
    }

    connect()

    return () => {
      destroyed = true
      clearTimeout(reconnectTimer)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [])

  return { quotes, connected, stale }
}

// ── Pre-market hook ───────────────────────────────────────────────────────────

// One batched request for the whole watchlist, and only while the pre-market
// session is actually open — polling per item around the clock exhausted the
// backend's sync-endpoint threadpool for data that doesn't exist most of the day.
function usePreMarketQuotes(symbols: string[]): Record<string, PreMarketData> {
  const [preMarkets, setPreMarkets] = useState<Record<string, PreMarketData>>({})

  useEffect(() => {
    let cancelled = false

    async function tick() {
      if (getSessionState() !== 'PRE') {
        setPreMarkets((prev) => (Object.keys(prev).length ? {} : prev))
        return
      }
      if (!symbols.length) return
      try {
        const data = await fetchPreMarketBatch(symbols)
        if (!cancelled) setPreMarkets(data)
      } catch {}
    }

    tick()
    const id = setInterval(tick, 15_000)
    return () => { cancelled = true; clearInterval(id) }
  }, [symbols])

  return preMarkets
}

// ── WatchlistItem ─────────────────────────────────────────────────────────────

interface WatchlistItemProps {
  symbol: string
  quote: Quote | null
  preMarket: PreMarketData | null
  isActive: boolean
  onSelect: () => void
  onRemove: () => void
}

function WatchlistItem({ symbol, quote, preMarket, isActive, onSelect, onRemove }: WatchlistItemProps) {
  const localRef = useRef<HTMLDivElement | null>(null)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: symbol })
  const setRefs = useCallback((el: HTMLDivElement | null) => {
    localRef.current = el
    setNodeRef(el)
  }, [setNodeRef])

  const [panelPos, setPanelPos] = useState<{ top: number; left: number } | null>(null)
  const [alertPrice, setAlertPrice] = useState('')
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above')
  const bellRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const { alerts, addAlert, removeAlert } = useStore()
  const symbolAlerts = alerts.filter((a) => a.symbol === symbol)
  const hasActiveAlerts = symbolAlerts.some((a) => !a.triggered)

  useEffect(() => {
    if (!panelPos) return
    function handleDown(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setPanelPos(null)
    }
    function handleScroll() { setPanelPos(null) }
    document.addEventListener('mousedown', handleDown)
    document.addEventListener('scroll', handleScroll, true)
    return () => {
      document.removeEventListener('mousedown', handleDown)
      document.removeEventListener('scroll', handleScroll, true)
    }
  }, [panelPos])

  function openAlertPanel() {
    if (bellRef.current) {
      const rect = bellRef.current.getBoundingClientRect()
      setAlertPrice(quote ? quote.close.toFixed(2) : '')
      setAlertDirection('above')
      setPanelPos({ top: rect.top, left: rect.right + 6 })
    }
  }

  useEffect(() => {
    if (isActive) localRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [isActive])

  const changePct = quote?.change_pct ?? 0
  const isBull = changePct >= 0

  return (
    <div
      ref={setRefs}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'group flex items-center gap-1 px-2 py-2.5 cursor-pointer transition-colors duration-150 relative',
        isActive
          ? 'bg-surface-3 border-l-2 border-primary'
          : 'hover:bg-surface-2 border-l-2 border-transparent',
        isDragging && 'opacity-50 z-10 shadow-lg'
      )}
      onClick={onSelect}
    >
      {/* Drag handle */}
      <button
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 p-1 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground flex-shrink-0 focus:outline-none"
        aria-label="Drag to reorder"
      >
        <GripVertical className="w-3 h-3" />
      </button>

      {/* Quote content */}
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
        {preMarket && preMarket.available && preMarket.price != null && (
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

      {/* Alert bell + remove */}
      <div className="flex items-center gap-0.5 flex-shrink-0">
        <button
          ref={bellRef}
          onClick={(e) => {
            e.stopPropagation()
            requestNotificationPermission()
            openAlertPanel()
          }}
          className={cn(
            'p-1 rounded hover:bg-surface-3 focus:outline-none transition-opacity duration-150',
            hasActiveAlerts
              ? 'opacity-100 text-warn'
              : 'opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground'
          )}
          aria-label="Price alerts"
        >
          {hasActiveAlerts ? <BellRing className="w-3 h-3" /> : <Bell className="w-3 h-3" />}
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onRemove() }}
          className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 p-1 rounded hover:bg-surface-3 text-muted-foreground hover:text-bear focus:outline-none"
          aria-label="Remove from watchlist"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Alert panel */}
      {panelPos && (
        <div
          ref={panelRef}
          style={{ position: 'fixed', top: panelPos.top, left: panelPos.left, zIndex: 9999 }}
          className="w-52 bg-surface-2 border border-border rounded-lg shadow-xl p-3"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2">
            Alerts — {symbol}
          </p>
          {symbolAlerts.length > 0 && (
            <div className="space-y-1.5 mb-3">
              {symbolAlerts.map((alert) => (
                <div key={alert.id} className="flex items-center gap-1.5">
                  <span className={cn(
                    'text-[9px] font-bold px-1 py-0.5 rounded',
                    alert.direction === 'above' ? 'bg-bull/20 text-bull' : 'bg-bear/20 text-bear'
                  )}>
                    {alert.direction === 'above' ? '↑' : '↓'}
                  </span>
                  <span className={cn(
                    'flex-1 font-mono text-[10px]',
                    alert.triggered ? 'line-through text-muted-foreground' : 'text-foreground'
                  )}>
                    ${alert.price.toFixed(2)}
                  </span>
                  {alert.triggered && <span className="text-[9px] text-warn">✓</span>}
                  <button onClick={() => removeAlert(alert.id)} className="text-muted-foreground hover:text-bear transition-colors">
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="space-y-1.5">
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Target price"
              value={alertPrice}
              onChange={(e) => setAlertPrice(e.target.value)}
              className="w-full bg-surface-1 border border-border rounded px-2 py-1 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
              onClick={(e) => e.stopPropagation()}
            />
            <div className="flex gap-1">
              <button
                onClick={(e) => { e.stopPropagation(); setAlertDirection('above') }}
                className={cn(
                  'flex-1 text-[10px] py-1 rounded font-semibold transition-colors',
                  alertDirection === 'above'
                    ? 'bg-bull/20 text-bull ring-1 ring-bull/40'
                    : 'bg-surface-3 text-muted-foreground hover:text-foreground'
                )}
              >↑ Above</button>
              <button
                onClick={(e) => { e.stopPropagation(); setAlertDirection('below') }}
                className={cn(
                  'flex-1 text-[10px] py-1 rounded font-semibold transition-colors',
                  alertDirection === 'below'
                    ? 'bg-bear/20 text-bear ring-1 ring-bear/40'
                    : 'bg-surface-3 text-muted-foreground hover:text-foreground'
                )}
              >↓ Below</button>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation()
                const price = parseFloat(alertPrice)
                if (!isNaN(price) && price > 0) {
                  addAlert(symbol, price, alertDirection)
                  setPanelPos(null)
                }
              }}
              className="w-full bg-primary/90 hover:bg-primary text-primary-foreground text-[10px] font-semibold py-1.5 rounded transition-colors"
            >
              Set Alert
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Watchlist ─────────────────────────────────────────────────────────────────

export default function Watchlist() {
  const { watchlist, activeSymbol, setSymbol, addToWatchlist, removeFromWatchlist, reorderWatchlist } = useStore()
  const { quotes, connected, stale } = useQuoteSocket(watchlist)
  const preMarkets = usePreMarketQuotes(watchlist)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIndex = watchlist.indexOf(active.id as string)
      const newIndex = watchlist.indexOf(over.id as string)
      reorderWatchlist(arrayMove(watchlist, oldIndex, newIndex))
    }
  }

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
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
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={cn(
                    'w-1.5 h-1.5 rounded-full flex-shrink-0',
                    !connected ? 'bg-muted-foreground/40'
                    : stale ? 'bg-amber-400'
                    : 'bg-emerald-500 animate-pulse'
                  )}
                />
              </TooltipTrigger>
              <TooltipContent side="right">
                {!connected ? 'Reconnecting…' : stale ? 'Data delayed — provider throttling' : 'Live streaming'}
              </TooltipContent>
            </Tooltip>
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
        </div>

        {/* Sortable list */}
        <ScrollArea className="flex-1">
          {watchlist.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 px-4 text-center">
              <Star className="w-8 h-8 text-muted-foreground/30" />
              <p className="text-xs text-muted-foreground">Add symbols to watchlist</p>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={watchlist} strategy={verticalListSortingStrategy}>
                {watchlist.map((symbol, i) => (
                  <div key={symbol}>
                    <WatchlistItem
                      symbol={symbol}
                      quote={quotes[symbol] ?? null}
                      preMarket={preMarkets[symbol] ?? null}
                      isActive={symbol === activeSymbol}
                      onSelect={() => setSymbol(symbol)}
                      onRemove={() => removeFromWatchlist(symbol)}
                    />
                    {i < watchlist.length - 1 && <Separator />}
                  </div>
                ))}
              </SortableContext>
            </DndContext>
          )}
        </ScrollArea>
      </div>
    </TooltipProvider>
  )
}
