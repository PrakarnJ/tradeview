import { useState, useEffect, useCallback } from 'react'
import { BarChart2, Download, SlidersHorizontal, X } from 'lucide-react'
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
import SRAnalysis from '@/components/AIAnalysis/SRAnalysis'
import PortfolioPanel from '@/components/Portfolio/PortfolioPanel'
import Screener from '@/components/Screener/Screener'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/toaster'
import { useStore } from '@/store'
import { fetchIntervalConfig, fetchOHLCV } from '@/api/market'
import { cn } from '@/lib/utils'

type Tab = 'chart' | 'details' | 'news' | 'ai' | 'portfolio'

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
  const [compareInput, setCompareInput] = useState('')
  const [compareSymbol, setCompareSymbol] = useState('')
  const { activeSymbol, period, interval, setIntervalConfig, setSymbol } = useStore()

  const clearCompare = useCallback(() => {
    setCompareSymbol('')
    setCompareInput('')
  }, [])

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
                {activeTab === 'portfolio' && (
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Portfolio</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {/* Tabs */}
                {(['chart', 'details', 'news', 'ai', 'portfolio'] as Tab[]).map((tab) => (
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
                    {/* Compare symbol control */}
                    {compareSymbol ? (
                      <div className="flex items-center gap-1 px-2 py-0.5 bg-surface-2 border border-border rounded">
                        <span className="text-[10px] text-muted-foreground">vs</span>
                        <span className="text-[11px] font-mono font-semibold" style={{ color: '#A78BFA' }}>
                          {compareSymbol}
                        </span>
                        <button onClick={clearCompare} className="ml-0.5">
                          <X className="w-2.5 h-2.5 text-muted-foreground hover:text-foreground" />
                        </button>
                      </div>
                    ) : (
                      <input
                        type="text"
                        placeholder="vs…"
                        value={compareInput}
                        onChange={(e) => setCompareInput(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && compareInput.trim()) setCompareSymbol(compareInput.trim())
                          if (e.key === 'Escape') setCompareInput('')
                        }}
                        className="w-14 h-6 bg-surface-2 border border-border rounded px-2 text-[11px] font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                      />
                    )}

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
              {activeTab === 'chart'     && <Chart compareSymbol={compareSymbol} onCompareError={clearCompare} />}
              {activeTab === 'details'   && <FundamentalsPanel />}
              {activeTab === 'news'      && <NewsPanel />}
              {activeTab === 'ai'        && (
                <div className="h-full overflow-y-auto">
                  <AIAnalysis />
                  <SRAnalysis />
                </div>
              )}
              {activeTab === 'portfolio' && (
                <PortfolioPanel onNavigate={(s) => { setSymbol(s); setActiveTab('chart') }} />
              )}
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
