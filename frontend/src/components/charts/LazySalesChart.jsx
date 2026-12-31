import { lazy, Suspense } from "react";
import { AnimatedCard } from "../motion/AnimatedCard";

const SalesChart = lazy(() =>
  import("./SalesChart").then((module) => ({
    default: module.SalesChart,
  }))
);

const LoadingFallback = () => (
  <AnimatedCard delay={0.12} className="flex flex-col">
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-base font-bold tracking-[-0.015em] text-content">Sales Overview & Trend</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Sample sales &amp; order trend (temporary mock preview)
        </p>
      </div>
      <div className="inline-flex self-start rounded-xl border border-outline bg-surface-muted p-0.5">
        <div className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-surface text-primary-700 shadow-xs ring-1 ring-inset ring-outline/80" aria-hidden="true">
          7 Days
        </div>
      </div>
    </div>
    <div className="h-64 w-full sm:h-72">
      <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-outline bg-surface-muted/60 text-sm text-content-muted">
        <div className="sm-shimmer h-28 w-4/5 rounded-xl" />
      </div>
    </div>
  </AnimatedCard>
);

export const LazySalesChart = ({ ...props }) => (
  <Suspense fallback={<LoadingFallback />}>
    <SalesChart {...props} />
  </Suspense>
);