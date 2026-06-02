import { useState, useEffect } from 'react'
import { BarChart2 } from 'lucide-react'
import TopBar from '@/components/TopBar/TopBar'
import Watchlist from '@/components/Watchlist/Watchlist'
import SymbolInfo from '@/components/SymbolInfo/SymbolInfo'
import TimeframeSelector from '@/components/TimeframeSelector/TimeframeSelector'
import Chart from '@/components/Chart/Chart'
import SearchBar from '@/components/SearchBar/SearchBar'
import IndicatorPanel from '@/components/IndicatorPanel/IndicatorPanel'
import FundamentalsPanel from '@/components/FundamentalsPanel/FundamentalsPanel'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/toaster'
import { useStore } from '@/store'
import { fetchIntervalConfig } from '@/api/market'
import { cn } from '@/lib/utils'

export default function App() {
  const [searchOpen, setSearchOpen] = useState(false)
  const [indicatorOpen, setIndicatorOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'chart' | 'details'>('chart')
  const setIntervalConfig = useStore((s) => s.setIntervalConfig)

  useEffect(() => {
    fetchIntervalConfig().then(setIntervalConfig).catch(console.error)
  }, [setIntervalConfig])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  return (
    <TooltipProvider>
      <div className="flex flex-col h-screen w-screen bg-background overflow-hidden">
        <TopBar onSearchOpen={() => setSearchOpen(true)} />

        <div className="flex flex-1 overflow-hidden">
          <Watchlist />

          <div className="flex flex-col flex-1 overflow-hidden">
            <SymbolInfo />

            <div className="flex items-center justify-between px-4 h-10 bg-surface-1 border-b border-border flex-shrink-0">
              <div className="flex items-center gap-1">
                <TimeframeSelector />
              </div>
              <div className="flex items-center gap-1">
                {/* Chart / Details tabs */}
                {(['chart', 'details'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      'px-3 h-6 rounded text-[11px] font-medium capitalize transition-colors',
                      activeTab === tab
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {tab}
                  </button>
                ))}
                <div className="w-px h-4 bg-border mx-1" />
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => setIndicatorOpen(true)}
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  Indicators
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden">
              {activeTab === 'chart' ? <Chart /> : <FundamentalsPanel />}
            </div>
          </div>
        </div>

        <SearchBar open={searchOpen} onClose={() => setSearchOpen(false)} />
        <IndicatorPanel open={indicatorOpen} onClose={() => setIndicatorOpen(false)} />
        <Toaster />
      </div>
    </TooltipProvider>
  )
}
