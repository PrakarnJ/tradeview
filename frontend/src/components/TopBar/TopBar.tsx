import { useState, useEffect } from 'react'
import { Search, SlidersHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getMarketStatus } from '@/lib/market'

interface TopBarProps {
  onSearchOpen: () => void
  onScreenerOpen: () => void
}

export default function TopBar({ onSearchOpen, onScreenerOpen }: TopBarProps) {
  const isOpen = getMarketStatus()
  const [apiVersion, setApiVersion] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/health`)
      .then(r => r.json())
      .then(d => setApiVersion(d.version ?? null))
      .catch(() => {})
  }, [])

  return (
    <header className="flex items-center justify-between px-4 h-12 bg-surface-1 border-b border-border flex-shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-glow-sm flex-shrink-0">
          <span className="text-white font-bold text-sm tracking-tight">TV</span>
        </div>
        <span className="font-semibold text-sm tracking-wide text-foreground hidden sm:block">TradeView</span>
      </div>

      {/* Search trigger */}
      <Button
        variant="outline"
        className="flex items-center gap-2 w-64 justify-start text-muted-foreground hover:text-foreground bg-surface-2"
        onClick={onSearchOpen}
      >
        <Search className="w-3.5 h-3.5" />
        <span className="text-sm flex-1 text-left">Search symbol…</span>
        <kbd className="pointer-events-none hidden sm:inline-flex h-5 select-none items-center gap-1 rounded border border-border bg-surface-3 px-1.5 font-mono text-[10px] text-muted-foreground">
          Ctrl K
        </kbd>
      </Button>

      {/* Right controls */}
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          onClick={onScreenerOpen}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Screener
        </Button>
        <Badge variant={isOpen ? 'open' : 'closed'}>
          {isOpen ? '● MARKET OPEN' : '○ MARKET CLOSED'}
        </Badge>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="text-[10px] text-muted-foreground/60 font-mono cursor-default select-none hidden sm:block">
              v{__APP_VERSION__}
            </span>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs font-mono">
            <p>Frontend&nbsp;&nbsp;v{__APP_VERSION__}</p>
            <p>API&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{apiVersion ? `v${apiVersion}` : '…'}</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  )
}
