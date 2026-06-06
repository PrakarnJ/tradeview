import { useState, useEffect } from 'react'
import { BarChart2, Download, SlidersHorizontal } from 'lucide-react'
import TopBar from '@/components/TopBar/TopBar'
import Watchlist from '@/components/Watchlist/Watchlist'
import SymbolInfo from '@/components/SymbolInfo/SymbolInfo'
import TimeframeSelector from '@/components/TimeframeSelector/TimeframeSelector'
import Chart from '@/components/Chart/Chart'
import SearchBar from '@/components/SearchBar/SearchBar'
import IndicatorPanel from '@/components/IndicatorPanel/IndicatorPanel'
import FundamentalsPanel from '@/components/FundamentalsPanel/FundamentalsPanel'
import NewsPanel from '@/components/NewsPanel/NewsPanel'
import AIAnalysis from '@/components/AIAnalysis/AIAnalysis'
import Screener from '@/components/Screener/Screener'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/toaster'
import { useStore } from '@/store'
import { fetchIntervalConfig, fetchOHLCV } from '@/api/market'
import { cn } from '@/lib/utils'

type Tab = 'chart' | 'details' | 'news' | 'ai'

async function downloadCSV(symbol: string, period: string, interval: string) {
  const bars = await fetchOHLCV(symbol, period, interval)
  if (!bars.length) return
  const header = 'Date,Open,High,Low,Close,Volume'
  const rows = bars.map((b) => {
    const date = new Date(b.time * 1000).toISOString().split('T')[0]
    return `${date},${b.open},${b.high},${b.low},${b.close},${b.volume}`
  })
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${symbol}_${interval}_${period}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function App() {
  const [searchOpen, setSearchOpen] = useState(false)
  const [indicatorOpen, setIndicatorOpen] = useState(false)
  const [screenerOpen, setScreenerOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<Tab>('chart')
  const { activeSymbol, period, interval, setIntervalConfig } = useStore()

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
        <TopBar onSearchOpen={() => setSearchOpen(true)} onScreenerOpen={() => setScreenerOpen(true)} />

        <div className="flex flex-1 overflow-hidden">
          <Watchlist />

          <div className="flex flex-col flex-1 overflow-hidden">
            <SymbolInfo />

            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 h-10 bg-surface-1 border-b border-border flex-shrink-0">
              <div className="flex items-center gap-1">
                {activeTab === 'chart' && <TimeframeSelector />}
              </div>
              <div className="flex items-center gap-1">
                {/* Tabs */}
                {(['chart', 'details', 'news', 'ai'] as Tab[]).map((tab) => (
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

                {/* Chart-only controls */}
                {activeTab === 'chart' && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-2 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setIndicatorOpen(true)}
                    >
                      <BarChart2 className="w-3.5 h-3.5" />
                      Indicators
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => downloadCSV(activeSymbol, period, interval)}
                      title={`Export ${activeSymbol} OHLCV as CSV`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-hidden">
              {activeTab === 'chart'   && <Chart />}
              {activeTab === 'details' && <FundamentalsPanel />}
              {activeTab === 'news'    && <NewsPanel />}
              {activeTab === 'ai'      && <AIAnalysis />}
            </div>
          </div>
        </div>

        <SearchBar open={searchOpen} onClose={() => setSearchOpen(false)} />
        <IndicatorPanel open={indicatorOpen} onClose={() => setIndicatorOpen(false)} />
        <Screener open={screenerOpen} onClose={() => setScreenerOpen(false)} />
        <Toaster />
      </div>
    </TooltipProvider>
  )
}
