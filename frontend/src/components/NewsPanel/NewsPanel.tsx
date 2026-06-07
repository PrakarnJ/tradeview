import { useEffect, useState, useCallback } from 'react'
import { ExternalLink, RefreshCw, Newspaper } from 'lucide-react'
import { fetchNews, type NewsItem } from '@/api/market'
import { useStore } from '@/store'
import EconomicCalendar from '@/components/EconomicCalendar/EconomicCalendar'

function timeAgo(ts: number | null): string {
  if (!ts) return ''
  const diff = Math.floor((Date.now() / 1000) - ts)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

function SentimentBadge({ sentiment }: { sentiment: NewsItem['sentiment'] }) {
  if (sentiment === 'bullish') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-bull/15 text-bull border border-bull/30 flex-shrink-0 leading-none">
        ▲
      </span>
    )
  }
  if (sentiment === 'bearish') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-bear/15 text-bear border border-bear/30 flex-shrink-0 leading-none">
        ▼
      </span>
    )
  }
  return null
}

function NewsSkeleton() {
  return (
    <div className="flex flex-col divide-y divide-border animate-pulse">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2 px-4 py-4">
          <div className="h-3 w-3/4 rounded bg-surface-3" />
          <div className="h-3 w-1/2 rounded bg-surface-2" />
        </div>
      ))}
    </div>
  )
}

export default function NewsPanel() {
  const { activeSymbol } = useStore()
  const [news, setNews] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  const retry = useCallback(() => setRetryKey((k) => k + 1), [])

  useEffect(() => {
    let ignored = false
    setLoading(true)
    setError(null)
    fetchNews(activeSymbol)
      .then((data) => { if (!ignored) setNews(data) })
      .catch(() => { if (!ignored) setError('Failed to load news') })
      .finally(() => { if (!ignored) setLoading(false) })
    return () => { ignored = true }
  }, [activeSymbol, retryKey])

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Economic calendar always visible at top */}
      <EconomicCalendar />

      {/* News section */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-t border-border bg-surface-1 flex-shrink-0">
        <Newspaper className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
          {activeSymbol} News
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <NewsSkeleton />
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-sm text-muted-foreground p-8">
            <Newspaper className="w-8 h-8 text-muted-foreground/30" />
            <span>{error}</span>
            <button
              onClick={retry}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs border border-border hover:border-primary hover:text-primary transition-colors"
            >
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
          </div>
        ) : news.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-sm text-muted-foreground p-8">
            <Newspaper className="w-8 h-8 text-muted-foreground/30" />
            <span>No news available for {activeSymbol}</span>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {news.map((item, i) => (
              <a
                key={i}
                href={item.link}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-3 px-4 py-3.5 hover:bg-surface-2 transition-colors group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-1.5">
                    <SentimentBadge sentiment={item.sentiment} />
                    <p className="text-[13px] font-medium text-foreground leading-snug group-hover:text-primary transition-colors line-clamp-2">
                      {item.title}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 text-[11px] text-muted-foreground">
                    {item.publisher && <span className="truncate">{item.publisher}</span>}
                    {item.publisher && item.published_at && <span>·</span>}
                    {item.published_at && <span className="flex-shrink-0">{timeAgo(item.published_at)}</span>}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
