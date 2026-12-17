import { Loader2 } from "lucide-react";

export const LoadingState = ({ label, message }) => {
  const text = label || message || "Loading...";
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col items-center justify-center gap-3 px-4 py-10 text-content-muted">
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-50 ring-1 ring-primary-100">
        <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-primary-600" />
      </div>
      <p className="text-sm font-medium">{text}</p>
    </div>
  );
};

export const DashboardSkeleton = ({ cards = 4 }) => (
  <div aria-hidden="true" className="space-y-4 animate-pulse">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: cards }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-card border border-outline bg-surface p-4 shadow-card"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2.5">
              <div className="h-3 w-24 rounded bg-neutral-200" />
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
