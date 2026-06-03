export function getMarketStatus(): boolean {
  const now = new Date()
  const utcDay = now.getUTCDay()
  const totalMin = now.getUTCHours() * 60 + now.getUTCMinutes()
  // NYSE: 14:30–21:00 UTC, Mon–Fri
  return utcDay >= 1 && utcDay <= 5 && totalMin >= 870 && totalMin < 1260
}
