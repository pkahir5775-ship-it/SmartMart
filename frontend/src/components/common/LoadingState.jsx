import { Loader2 } from "lucide-react";

export const LoadingState = ({ label, message }) => {
  const text = label || message || "Loading...";
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-content-muted">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-50 ring-1 ring-primary-100">
        <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-primary-600" />
      </div>
      <p className="text-sm font-medium">{text}</p>
    </div>
  );
};

export const DashboardSkeleton = ({ cards = 4 }) => (
  <div aria-hidden="true" className="space-y-4 animate-pulse motion-reduce:animate-none">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: cards }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-card border border-outline bg-surface p-4 shadow-card"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2.5">
              <div className="h-3 w-24 rounded bg-neutral-200/80" />
              <div className="h-7 w-28 rounded bg-neutral-200" />
            </div>
            <div className="h-10 w-10 rounded-control bg-neutral-100" />
          </div>
          <div className="mt-3 h-3 w-36 rounded bg-neutral-100" />
        </div>
      ))}
    </div>
    <div className="h-64 rounded-card border border-outline bg-surface p-4 shadow-card" />
  </div>
);

export const TableSkeleton = ({ rows = 6, columns = 5 }) => (
  <div aria-hidden="true" className="sm-table-wrap animate-pulse motion-reduce:animate-none">
    <div className="border-b border-outline bg-surface-muted px-4 py-3">
      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, idx) => (
          <div key={idx} className="h-3 w-20 rounded bg-neutral-200/90" />
        ))}
      </div>
    </div>
    <div className="divide-y divide-neutral-100">
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          key={rowIdx}
          className="grid items-center gap-4 px-4 py-3.5"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }).map((_, colIdx) => (
            <div
              key={colIdx}
              className={`h-3.5 rounded bg-neutral-100 ${colIdx === 0 ? "w-3/4 bg-neutral-200/80" : "w-2/3"}`}
            />
          ))}
        </div>
      ))}
    </div>
  </div>
);
