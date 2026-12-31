import { lazy, Suspense } from "react";
import { AnimatedCard } from "../motion/AnimatedCard";

const RevenueChart = lazy(() =>
  import("./RevenueChart").then((module) => ({
    default: module.RevenueChart,
  }))
);

const LoadingFallback = () => (
  <AnimatedCard delay={0.16} className="flex flex-col">
    <div className="mb-4">
      <h2 className="text-base font-bold tracking-[-0.015em] text-content">Monthly Revenue vs Profit</h2>
      <p className="mt-0.5 text-xs text-content-muted">
        Sample 6-month revenue comparison (temporary mock preview)
      </p>
    </div>
    <div className="h-64 w-full sm:h-72">
      <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-outline bg-surface-muted/60 text-sm text-content-muted">
        <div className="sm-shimmer h-28 w-4/5 rounded-xl" />
      </div>
    </div>
  </AnimatedCard>
);

export const LazyRevenueChart = ({ ...props }) => (
  <Suspense fallback={<LoadingFallback />}>
    <RevenueChart {...props} />
  </Suspense>
);