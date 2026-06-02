export default function ChartSkeleton() {
  return (
    <div className="flex-1 w-full flex flex-col gap-2 p-4 bg-background animate-pulse">
      <div className="flex gap-1 items-end h-48">
        {Array.from({ length: 40 }).map((_, i) => (
          <div
            key={i}
            className="flex-1 bg-surface-3 rounded-sm opacity-60"
            style={{ height: `${30 + Math.sin(i * 0.5) * 20 + Math.random() * 30}%` }}
          />
        ))}
      </div>
      <div className="h-12 flex gap-1 items-end">
        {Array.from({ length: 40 }).map((_, i) => (
          <div
            key={i}
            className="flex-1 bg-surface-2 rounded-sm"
            style={{ height: `${20 + Math.random() * 60}%` }}
          />
        ))}
      </div>
      <div className="h-1 w-full bg-surface-2 rounded animate-shimmer" />
    </div>
  )
}
