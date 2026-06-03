import { useEffect, useState, useCallback } from 'react'
import { ExternalLink, RefreshCw, Newspaper } from 'lucide-react'
import { fetchNews, type NewsItem } from '@/api/market'
import { useStore } from '@/store'

function timeAgo(ts: number | null): string {
  if (!ts) return ''
  const diff = Math.floor((Date.now() / 1000) - ts)
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

function Skeleton() {
  return (
    <div className="flex flex-col divide-y divide-border animate-pulse">
      {Array.from({ length: 6 }).map((_, i) => (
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
    setLoading(true)
    setError(null)
    fetchNews(activeSymbol)
      .then(setNews)
      .catch(() => setError('Failed to load news'))
      .finally(() => setLoading(false))
  }, [activeSymbol, retryKey])

  if (loading) return <Skeleton />

  if (error || news.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-sm text-muted-foreground p-8">
        <Newspaper className="w-8 h-8 text-muted-foreground/30" />
        <span>{error ?? `No news available for ${activeSymbol}`}</span>
        {error && (
          <button
            onClick={retry}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs border border-border hover:border-primary hover:text-primary transition-colors"
          >
            <RefreshCw className="w-3 h-3" /> Retry
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col overflow-y-auto h-full divide-y divide-border">
      {news.map((item, i) => (
        <a
          key={i}
          href={item.link}
          target="_blank"
          rel="noreferrer"
          className="flex items-start gap-3 px-4 py-3.5 hover:bg-surface-2 transition-colors group"
        >
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-medium text-foreground leading-snug group-hover:text-primary transition-colors line-clamp-2">
              {item.title}
            </p>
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
  )
}
