import { Loader2 } from "lucide-react";

/** Generic inline spinner with label. Use for small loading states. */
export function LoadingSpinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-dark-400 text-sm">
      <Loader2 className="w-4 h-4 animate-spin" />
      <span>{label}</span>
    </div>
  );
}

/** Generic shimmer rows. Use when you don't know the exact layout. */
export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 rounded-xl bg-dark-800/50 border border-dark-700/40 animate-pulse"
        />
      ))}
    </div>
  );
}

// ─── Content-aware skeletons ──────────────────────────────────────────────────

/** Matches the stat-card grid (3-wide, icon + number). */
export function StatCardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={`grid gap-5 mb-8 grid-cols-1 md:grid-cols-${count}`}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="stat-card">
          <div className="w-12 h-12 rounded-xl bg-dark-700/60 animate-pulse flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-2.5 w-24 bg-dark-700/60 rounded-full animate-pulse" />
            <div className="h-6 w-16 bg-dark-700/40 rounded-lg animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Matches a list of incident / log rows. */
export function ListRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between p-4 rounded-xl bg-dark-900/40 border border-dark-700/20 animate-pulse"
        >
          <div className="flex-1 space-y-2 pr-4">
            <div className="h-3 bg-dark-700/60 rounded-full w-3/4" />
            <div className="h-2 bg-dark-700/40 rounded-full w-1/3" />
          </div>
          <div className="flex flex-col gap-1.5 items-end">
            <div className="h-5 w-16 bg-dark-700/40 rounded-full" />
            <div className="h-5 w-12 bg-dark-700/40 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Matches the kubernetes pods / resource table rows. */
export function TableRowsSkeleton({ rows = 6 }: { rows?: number }) {
  const widths = ["w-32", "w-20", "w-24", "w-16", "w-12"];
  return (
    <div className="space-y-1.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3 rounded-xl bg-dark-900/40 border border-dark-700/20 animate-pulse">
          <div className="w-2 h-2 rounded-full bg-dark-700/60 flex-shrink-0" />
          {widths.map((w, j) => (
            <div key={j} className={`h-2.5 ${w} bg-dark-700/40 rounded-full`} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Matches the admin user cards (email + feature checkboxes). */
export function UserCardsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="card animate-pulse">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div className="space-y-2">
              <div className="h-3 w-44 bg-dark-700/60 rounded-full" />
              <div className="h-2 w-28 bg-dark-700/40 rounded-full" />
            </div>
            <div className="flex gap-2">
              <div className="h-8 w-24 bg-dark-700/40 rounded-xl" />
              <div className="h-8 w-16 bg-dark-700/40 rounded-full" />
              <div className="h-8 w-8 bg-dark-700/40 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: 6 }).map((_, j) => (
              <div key={j} className="h-14 bg-dark-700/30 rounded-lg" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
