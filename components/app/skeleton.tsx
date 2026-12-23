import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Loading placeholders. `Skeleton` is the primitive (a soft shimmering block); the composed pieces below mirror the
 * real components' sizes so the page doesn't jump when data arrives. Route `loading.tsx` files compose them inside
 * `LoadingPage`, which announces the wait to screen readers once. Shimmer is off under reduced motion.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      data-slot="skeleton"
      className={cn(
        "relative overflow-hidden rounded-lg bg-gray-100",
        "motion-safe:after:absolute motion-safe:after:inset-0 motion-safe:after:-translate-x-full motion-safe:after:animate-shimmer",
        "motion-safe:after:bg-gradient-to-r motion-safe:after:from-transparent motion-safe:after:via-paper/70 motion-safe:after:to-transparent",
        className,
      )}
    />
  );
}

/** Wraps a route's placeholder: one polite status for assistive tech, and the same vertical rhythm as pages. */
export function LoadingPage({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="flex flex-col gap-6">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** PageHeader: title, description and (optionally) action buttons. */
export function PageHeaderSkeleton({ actions = 0 }: { actions?: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-2.5">
        <Skeleton className="h-8 w-56 max-w-[70vw]" />
        <Skeleton className="h-4 w-80 max-w-[80vw]" />
      </div>
      {actions > 0 && (
        <div className="flex gap-2">
          {Array.from({ length: actions }, (_, i) => (
            <Skeleton key={i} className="h-10 w-28 rounded-full" />
          ))}
        </div>
      )}
    </div>
  );
}

/** A row of StatTiles. */
export function StatTilesSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-paper p-5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-24" />
        </div>
      ))}
    </div>
  );
}

/** DataTable: header row plus `rows` lines with `columns` cells (first column wider). */
export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-paper">
      <div className="flex gap-6 border-b border-gray-200 bg-gray-50 px-4 py-3">
        {Array.from({ length: columns }, (_, c) => (
          <Skeleton key={c} className={cn("h-3", c === 0 ? "w-32" : "hidden w-16 sm:block")} />
        ))}
      </div>
      <div className="divide-y divide-gray-100">
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} data-slot="skeleton-row" className="flex items-center gap-6 px-4 py-3.5">
            {Array.from({ length: columns }, (_, c) => (
              <Skeleton
                key={c}
                className={cn(
                  "h-4",
                  c === 0 ? "w-40 flex-1 sm:flex-none" : "hidden w-20 sm:block",
                  c === columns - 1 && "ml-auto",
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A grid of cards (entities, dashboard shortcuts, data import/export panels). */
export function CardGridSkeleton({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          data-slot="skeleton-card"
          className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-paper p-5"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
        </div>
      ))}
    </div>
  );
}

/** A large framed block: upload dropzone, document preview, billing summary. */
export function PanelSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-4 rounded-2xl border border-gray-200 bg-paper p-6", className)}>
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-3 w-2/3" />
      <Skeleton className="mt-2 min-h-24 w-full flex-1 rounded-xl" />
    </div>
  );
}

/** Label + input pairs (settings forms). */
export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <div className="flex max-w-xl flex-col gap-5 rounded-2xl border border-gray-200 bg-paper p-6">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} data-slot="skeleton-field" className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      ))}
      <Skeleton className="h-10 w-32 self-start rounded-full" />
    </div>
  );
}
