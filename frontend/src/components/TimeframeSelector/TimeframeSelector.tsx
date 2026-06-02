import { useStore } from '@/store'
import { cn } from '@/lib/utils'

const CANDLES = [
  { label: '1m',  interval: '1m'  },
  { label: '2m',  interval: '2m'  },
  { label: '5m',  interval: '5m'  },
  { label: '15m', interval: '15m' },
  { label: '30m', interval: '30m' },
  { label: '90m', interval: '90m' },
  { label: '1H',  interval: '1h'  },
  { label: '1D',  interval: '1d'  },
  { label: '5D',  interval: '5d'  },
  { label: '1W',  interval: '1wk' },
  { label: '1M',  interval: '1mo' },
  { label: '3M',  interval: '3mo' },
]

const ALL_RANGES = [
  { label: '1D',  period: '1d'  },
  { label: '5D',  period: '5d'  },
  { label: '1M',  period: '1mo' },
  { label: '3M',  period: '3mo' },
  { label: '6M',  period: '6mo' },
  { label: '1Y',  period: '1y'  },
  { label: '2Y',  period: '2y'  },
  { label: '5Y',  period: '5y'  },
  { label: '10Y', period: '10y' },
  { label: 'YTD', period: 'ytd' },
  { label: 'MAX', period: 'max' },
]

function PillBtn({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'px-2.5 py-1 text-xs rounded-md transition-all duration-150 font-medium',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        active
          ? 'bg-primary text-white shadow-glow-sm'
          : 'text-muted-foreground hover:text-foreground hover:bg-surface-3'
      )}
    >
      {children}
    </button>
  )
}

export default function TimeframeSelector() {
  const { interval, period, setInterval, setPeriod, intervalConfig } = useStore()
  const validPeriods = intervalConfig?.[interval]?.valid_periods ?? []
  const ranges = ALL_RANGES.filter((r) => validPeriods.includes(r.period))

  return (
    <div className="flex items-center gap-3">
      {/* Candle size */}
      <div className="flex items-center gap-0.5 p-1 bg-surface-2 rounded-lg border border-border overflow-x-auto">
        {CANDLES.map((c) => (
          <PillBtn key={c.interval} active={interval === c.interval} onClick={() => setInterval(c.interval)}>
            {c.label}
          </PillBtn>
        ))}
      </div>

      <span className="text-border select-none flex-shrink-0">|</span>

      {/* Range — only shows periods valid for the active interval */}
      <div className="flex items-center gap-0.5 p-1 bg-surface-2 rounded-lg border border-border">
        {ranges.map((r) => (
          <PillBtn key={r.period} active={period === r.period} onClick={() => setPeriod(r.period)}>
            {r.label}
          </PillBtn>
        ))}
      </div>
    </div>
  )
}
