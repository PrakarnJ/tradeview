import { useEffect, useState, useCallback, useRef } from 'react'
import { TrendingUp } from 'lucide-react'
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '@/components/ui/command'
import { Badge } from '@/components/ui/badge'
import { searchSymbols, type SymbolResult } from '@/api/market'
import { useStore } from '@/store'

const POPULAR: SymbolResult[] = [
  { symbol: 'AAPL',  name: 'Apple Inc.',              market: 'US' },
  { symbol: 'MSFT',  name: 'Microsoft Corporation',   market: 'US' },
  { symbol: 'NVDA',  name: 'NVIDIA Corporation',      market: 'US' },
  { symbol: 'GOOGL', name: 'Alphabet Inc.',            market: 'US' },
  { symbol: 'AMZN',  name: 'Amazon.com Inc.',          market: 'US' },
  { symbol: 'META',  name: 'Meta Platforms Inc.',      market: 'US' },
  { symbol: 'TSLA',  name: 'Tesla Inc.',               market: 'US' },
]

interface SearchBarProps {
  open: boolean
  onClose: () => void
}

export default function SearchBar({ open, onClose }: SearchBarProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SymbolResult[]>([])
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { setSymbol } = useStore()

  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); return }
    setLoading(true)
    try {
      const res = await searchSymbols(q)
      setResults(res)
    } catch {
      setResults([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => doSearch(query), 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, doSearch])

  useEffect(() => { if (!open) setQuery('') }, [open])

  function select(symbol: string) {
    setSymbol(symbol)
    onClose()
  }

  const displayList = query.trim() ? results : POPULAR

  return (
    <CommandDialog open={open} onOpenChange={(v) => !v && onClose()}>
      <CommandInput
        placeholder="Search symbol or company name…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        {loading && (
          <div className="py-6 text-center text-sm text-muted-foreground">Searching…</div>
        )}

        {!loading && query && results.length === 0 && (
          <CommandEmpty>No results for "{query}"</CommandEmpty>
        )}

        {!loading && !query && (
          <div className="flex items-center gap-1.5 px-3 pt-2 pb-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
            <TrendingUp className="w-3 h-3" /> Popular
          </div>
        )}

        {!loading && displayList.length > 0 && (
          <CommandGroup heading="US Stocks">
            {displayList.map((r) => (
              <CommandItem key={r.symbol} value={r.symbol} onSelect={() => select(r.symbol)}>
                <Badge variant="US">US</Badge>
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-foreground">{r.symbol}</span>
                  <span className="ml-2 text-xs text-muted-foreground truncate">{r.name}</span>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}
