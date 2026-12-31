import { lazy, Suspense } from "react";
import { AnimatedCard } from "../motion/AnimatedCard";

const SalesTrendChart = lazy(() =>
  import("./SalesTrendChart").then((module) => ({
    default: module.SalesTrendChart,
  }))
);

const LoadingFallback = () => (
  <AnimatedCard className="flex h-full flex-col">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-[-0.015em] text-content">Revenue and transactions</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Revenue and completed sales for this date range.
        </p>
      </div>
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200/70" aria-hidden="true" />
    </div>
    <div
      className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-outline bg-surface-muted/60 text-sm text-content-muted sm:h-72"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="sm-shimmer h-28 w-4/5 rounded-xl" />
      <span className="text-xs font-medium">Loading chart...</span>
    </div>
  </AnimatedCard>
);

export const LazySalesTrendChart = ({ ...props }) => (
  <Suspense fallback={<LoadingFallback />}>
    <SalesTrendChart {...props} />
  </Suspense>
);