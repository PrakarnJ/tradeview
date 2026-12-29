import client from './client'

export interface IntervalMeta {
  label: string
  valid_periods: string[]
  default_period: string
  ttl_seconds: number
  intraday: boolean
}

export interface OHLCVBar {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface Quote extends OHLCVBar {
  change: number
  change_pct: number
}

export interface SymbolResult {
  symbol: string
  name: string
  market: 'US'
}

export interface IndicatorPoint {
  time: number
  value?: number
  upper?: number
  middle?: number
  lower?: number
  macd?: number
  signal?: number
  histogram?: number
  k?: number
  d?: number
  adx?: number
  plus_di?: number
  minus_di?: number
  buysell?: 'buy' | 'sell'
  strength?: number
}

export async function fetchOHLCV(
  symbol: string,
  period = '1y',
  interval = '1d'
): Promise<OHLCVBar[]> {
  const res = await client.get('/api/ohlcv', { params: { symbol, period, interval } })
  return res.data.data
}

export async function fetchIndicators(
  symbol: string,
  period: string,
  interval: string,
  indicators: string[]
): Promise<Record<string, IndicatorPoint[]>> {
  if (!indicators.length) return {}
  const res = await client.get('/api/indicators', {
    params: { symbol, period, interval, indicators: indicators.join(',') },
  })
  return res.data.indicators
}

export async function searchSymbols(q: string): Promise<SymbolResult[]> {
  if (!q.trim()) return []
  const res = await client.get('/api/search', { params: { q } })
  return res.data.results
}

export async function fetchQuote(symbol: string): Promise<Quote | null> {
  const res = await client.get('/api/quote', { params: { symbol } })
  return res.data.quote
}

export async function fetchIntervalConfig(): Promise<Record<string, IntervalMeta>> {
  const res = await client.get('/api/intervals')
  return res.data.intervals
}

export interface Fundamentals {
  symbol: string
  name: string | null
  sector: string | null
  industry: string | null
  description: string | null
  employees: number | null
  website: string | null
  valuation: {
    market_cap: number | null
    enterprise_value: number | null
    trailing_pe: number | null
    forward_pe: number | null
    peg_ratio: number | null
    price_to_sales: number | null
    price_to_book: number | null
    ev_to_ebitda: number | null
  }
  profitability: {
    gross_margin: number | null
    operating_margin: number | null
    net_margin: number | null
    roe: number | null
    roa: number | null
    eps_ttm: number | null
    eps_forward: number | null
  }
  growth: {
    revenue_growth_yoy: number | null
    earnings_growth_yoy: number | null
    earnings_quarterly_growth: number | null
  }
  health: {
    total_cash: number | null
    total_debt: number | null
    free_cash_flow: number | null
    operating_cash_flow: number | null
    debt_to_equity: number | null
    current_ratio: number | null
  }
  market: {
    beta: number | null
    fifty_two_week_high: number | null
    fifty_two_week_low: number | null
    avg_volume: number | null
    dividend_yield: number | null
    payout_ratio: number | null
  }
}

export async function fetchFundamentals(symbol: string): Promise<Fundamentals> {
  const res = await client.get('/api/fundamentals', { params: { symbol }, timeout: 60000 })
  return res.data
}

export interface NewsItem {
  title: string
  publisher: string | null
  link: string
  published_at: number | null
  sentiment: 'bullish' | 'bearish' | 'neutral'
}

export async function fetchNews(symbol: string): Promise<NewsItem[]> {
  const res = await client.get('/api/news', { params: { symbol } })
  return res.data.news
}

export interface Earnings {
  earnings_date: string | null
  eps_estimate: number | null
  eps_low: number | null
  eps_high: number | null
  revenue_estimate: number | null
  revenue_low: number | null
  revenue_high: number | null
}

export async function fetchEarnings(symbol: string): Promise<Earnings | null> {
  const res = await client.get('/api/earnings', { params: { symbol } })
  return res.data.earnings
}

export interface PreMarketData {
  symbol: string
  available: boolean
  session?: 'PRE'
  price?: number
  change?: number
  change_pct?: number
  time?: number
  market_state: string
}

export async function fetchPreMarket(symbol: string): Promise<PreMarketData> {
  const res = await client.get('/api/premarket', { params: { symbol } })
  return res.data
}

export async function fetchPreMarketBatch(symbols: string[]): Promise<Record<string, PreMarketData>> {
  if (!symbols.length) return {}
  const res = await client.get('/api/premarket-batch', { params: { symbols: symbols.join(',') } })
  return res.data.data
}

export interface AIAnalysisResult {
  recommendation: 'BUY' | 'SELL' | 'HOLD'
  confidence: 'HIGH' | 'MEDIUM' | 'LOW'
  buy_target: number | null
  sell_target: number
  stop_loss: number
  risk_reward: number | null
  signals: string[]
  rationale: string
}

export interface AIAnalysisResponse {
  symbol: string
  current_price: number
  analysis: AIAnalysisResult
  generated_at: number
}

export async function fetchAIAnalysis(
  symbol: string,
  period = '1y',
  interval = '1d'
): Promise<AIAnalysisResponse> {
  const res = await client.get('/api/ai-analysis', {
    params: { symbol, period, interval },
    timeout: 60000,
  })
  return res.data
}

export interface ScreenerRow {
  symbol: string
  close: number
  change: number
  change_pct: number
  volume: number
}

export async function fetchScreener(symbols: string[]): Promise<ScreenerRow[]> {
  if (!symbols.length) return []
  const res = await client.get('/api/screener', { params: { symbols: symbols.join(',') } })
  return res.data.results
}

export interface TvRating {
  rating: 'STRONG_BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG_SELL'
  buy: number
  sell: number
  neutral: number
}

export interface TvRatingsResponse {
  ratings: Record<string, TvRating>
  rate_limited: boolean
}

export async function fetchTvRatings(symbols: string[]): Promise<TvRatingsResponse> {
  if (!symbols.length) return { ratings: {}, rate_limited: false }
  const res = await client.get('/api/tv-ratings', {
    params: { symbols: symbols.join(',') },
    timeout: 60000,
  })
  return res.data
}

export interface CalendarEvent {
  title: string
  date: string
  time: string
  impact: 'High' | 'Medium'
  forecast: string
  previous: string
}

export async function fetchCalendar(): Promise<CalendarEvent[]> {
  const res = await client.get('/api/calendar')
  return res.data
}

export interface SignalResult {
  signal: 'BUY' | 'SELL' | 'NEUTRAL'
  strength: number
}

export async function fetchSignalScan(symbols: string[]): Promise<Record<string, SignalResult>> {
  if (!symbols.length) return {}
  const res = await client.get('/api/signal-scan', { params: { symbols: symbols.join(',') } })
  return res.data.signals
}

export interface SRLevel {
  price: number
  strength: 'STRONG' | 'MODERATE' | 'WEAK'
  types: string[]
  note: string
}

export interface SRAnalysisResponse {
  symbol: string
  current_price: number
  support_levels: SRLevel[]
  resistance_levels: SRLevel[]
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL'
  key_observation: string
  generated_at: number
}

export async function fetchSRAnalysis(
  symbol: string,
  period = '1y',
  interval = '1d'
): Promise<SRAnalysisResponse> {
  const res = await client.get('/api/sr-analysis', {
    params: { symbol, period, interval },
    timeout: 60000,
  })
  return res.data
}
