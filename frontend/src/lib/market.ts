export function getMarketStatus(): boolean {
  const now = new Date()
  const utcDay = now.getUTCDay()
  const totalMin = now.getUTCHours() * 60 + now.getUTCMinutes()
  // NYSE: 14:30–21:00 UTC, Mon–Fri
  return utcDay >= 1 && utcDay <= 5 && totalMin >= 870 && totalMin < 1260
}

export type SessionState = 'PRE' | 'REGULAR' | 'POST' | 'CLOSED'

export function getSessionState(): SessionState {
  const now = new Date()
  const utcDay = now.getUTCDay()
  const totalMin = now.getUTCHours() * 60 + now.getUTCMinutes()
  if (utcDay < 1 || utcDay > 5) return 'CLOSED'
  // Pre-market: 09:00–14:30 UTC (≈ 4:00–9:30 AM ET)
  if (totalMin >= 540 && totalMin < 870) return 'PRE'
  // Regular: 14:30–21:00 UTC
  if (totalMin >= 870 && totalMin < 1260) return 'REGULAR'
  // After-hours: 21:00–01:00 UTC (≈ 4:00–8:00 PM ET)
  if (totalMin >= 1260 || totalMin < 60) return 'POST'
  return 'CLOSED'
}
