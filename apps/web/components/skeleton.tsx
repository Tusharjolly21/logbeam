/** Placeholder shapes shown while a page's data loads. They match the real layout so nothing jumps when it arrives. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

export function CardSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="card p-5" aria-hidden>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-4 h-8 w-56 !rounded-xl" />
      <div className="mt-5 space-y-2.5">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-8 !rounded-lg" />
        ))}
      </div>
    </div>
  );
}

/** Toolbar, KPI strip with chart, then a grid of report cards: the shape of the overview. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-5">
      <div className="flex gap-2">
        <Skeleton className="h-10 w-80 !rounded-xl" />
        <Skeleton className="h-10 w-10 !rounded-xl" />
      </div>
      <div className="card overflow-hidden" aria-hidden>
        <div className="grid grid-cols-2 border-b border-line lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="px-5 py-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-3 h-8 w-28" />
            </div>
          ))}
        </div>
        <Skeleton className="m-5 h-64 !rounded-xl" />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <CardSkeleton />
        <CardSkeleton />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
