import { lazy, Suspense } from "react";
import { AnimatedCard } from "../motion/AnimatedCard";

const CategorySalesChart = lazy(() =>
  import("./CategorySalesChart").then((module) => ({
    default: module.CategorySalesChart,
  }))
);

const LoadingFallback = () => (
  <AnimatedCard className="flex h-full flex-col">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-[-0.015em] text-content">Category revenue</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Sales are grouped using each product&apos;s current category.
        </p>
      </div>
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200/70" aria-hidden="true" />
    </div>
    <div
      className="flex h-64 items-center justify-center rounded-xl border border-dashed border-outline bg-surface-muted/50 text-sm text-content-muted sm:h-72"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="sm-shimmer h-28 w-4/5 rounded-xl" />
      <span className="text-xs font-medium">Loading chart...</span>
    </div>
  </AnimatedCard>
);

export const LazyCategorySalesChart = ({ ...props }) => (
  <Suspense fallback={<LoadingFallback />}>
    <CategorySalesChart {...props} />
  </Suspense>
);