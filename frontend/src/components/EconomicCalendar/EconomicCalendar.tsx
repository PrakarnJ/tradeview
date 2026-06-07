import { useState, useEffect, useCallback } from 'react'
import { RefreshCw, ChevronDown, ChevronUp, CalendarDays } from 'lucide-react'
import { fetchCalendar, type CalendarEvent } from '@/api/market'
import { cn } from '@/lib/utils'

function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

function ImpactDot({ impact }: { impact: 'High' | 'Medium' }) {
  return (
    <span
      className={cn(
        'inline-block w-1.5 h-1.5 rounded-full flex-shrink-0',
        impact === 'High' ? 'bg-rose-500' : 'bg-amber-400'
      )}
    />
  )
}

export default function EconomicCalendar() {
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(false)
    try {
      const data = await fetchCalendar()
      setEvents(data)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const byDate = events.reduce<Record<string, CalendarEvent[]>>((acc, e) => {
    if (!acc[e.date]) acc[e.date] = []
    acc[e.date].push(e)
    return acc
  }, {})
  const sortedDates = Object.keys(byDate).sort()

  return (
    <div className="flex-shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-surface-1">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
            Economic Events
          </span>
          {!loading && events.length > 0 && (
            <span className="text-[9px] text-muted-foreground/50">{events.length} this week</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="text-muted-foreground hover:text-foreground transition-colors"
            title="Refresh events"
          >
            <RefreshCw className={cn('w-3 h-3', refreshing && 'animate-spin')} />
          </button>
          <button
            onClick={() => setOpen((v) => !v)}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Body */}
      {open && (
        <div className="max-h-52 overflow-y-auto bg-surface-1">
          {loading ? (
            <div className="animate-pulse divide-y divide-border">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-surface-3 flex-shrink-0" />
                  <div className="h-2.5 w-10 bg-surface-3 rounded" />
                  <div className="h-2.5 flex-1 bg-surface-3 rounded" />
                  <div className="h-2.5 w-14 bg-surface-2 rounded" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="flex items-center justify-center gap-2 py-5 text-[11px] text-muted-foreground">
              <span>Failed to load events</span>
              <button
                onClick={() => load()}
                className="text-primary hover:underline"
              >
                Retry
              </button>
            </div>
          ) : events.length === 0 ? (
            <div className="flex items-center justify-center py-5 text-[11px] text-muted-foreground">
              No scheduled events this week
            </div>
          ) : (
            sortedDates.map((date) => (
              <div key={date}>
                <div className="sticky top-0 px-4 py-1 bg-surface-2 border-b border-border">
                  <span className="text-[9px] uppercase tracking-widest text-muted-foreground font-medium">
                    {formatDate(date)}
                  </span>
                </div>
                {byDate[date].map((e, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 px-4 py-1.5 border-b border-border last:border-0 hover:bg-surface-2 text-[11px] group"
                  >
                    <ImpactDot impact={e.impact} />
                    <span className="font-mono text-muted-foreground w-10 flex-shrink-0 text-[10px]">
                      {e.time}
                    </span>
                    <span className="flex-1 text-foreground truncate" title={e.title}>
                      {e.title}
                    </span>
                    {e.forecast && (
                      <span className="text-[10px] text-muted-foreground flex-shrink-0 hidden group-hover:inline sm:inline">
                        F: <span className="text-foreground">{e.forecast}</span>
                      </span>
                    )}
                    {e.previous && (
                      <span className="text-[10px] text-muted-foreground flex-shrink-0">
                        P: {e.previous}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
