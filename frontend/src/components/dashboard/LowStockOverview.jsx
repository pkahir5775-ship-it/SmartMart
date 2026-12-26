import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { AnimatedCard } from "../motion/AnimatedCard";
import { Badge } from "../common/Badge";
import { LoadingState } from "../common/LoadingState";

export const LowStockOverview = ({ items = [], loading = false }) => {
  const reducedMotion = useReducedMotion();

  return (
    <AnimatedCard delay={0.14} className="flex h-full flex-col">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold tracking-[-0.015em] text-content">
              Low Stock Overview
            </h2>
            <Badge tone="info" dot>Live</Badge>
          </div>
          <p className="mt-0.5 text-xs text-content-muted">
            Products at or below minimum stock threshold.
          </p>
        </div>

        <Link
          to="/inventory"
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-control border border-outline bg-surface px-3 text-xs font-semibold text-primary-700 transition-colors hover:border-primary-200 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          Inventory
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <LoadingState label="Checking stock levels..." />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-control border border-dashed border-neutral-300/80 bg-surface-muted/70 px-4 py-8 text-center">
          <span className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-success-50 text-success-600 ring-1 ring-inset ring-success-200/80">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-content">
            All stock levels healthy
          </p>
          <p className="mt-1 text-xs text-content-muted">
            No active products are currently below their minimum threshold.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const currentStock = item.totalStock ?? 0;
            const threshold = item.minStockLevel || 1;
            const ratio = Math.min(100, Math.round((currentStock / threshold) * 100));
            const isOutOfStock = currentStock <= 0;
            const isCritical = isOutOfStock || ratio <= 30;

            return (
              <motion.div
                key={item._id}
                initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reducedMotion ? 0 : 0.18,
                  delay: reducedMotion ? 0 : idx * 0.035,
                  ease: "easeOut"
                }}
                className="rounded-control border border-outline bg-surface-muted/55 p-3.5 transition-colors hover:border-primary-200/70 hover:bg-primary-50/20"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-content">
                      {item.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-content-muted">
                      <span className="font-mono">{item.sku}</span> • {item.categoryId?.name || "Uncategorized"}
                    </p>
                  </div>

                  <Badge tone={isCritical ? "danger" : "warning"}>
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    {currentStock} / {item.minStockLevel}
                  </Badge>
                </div>

                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200/80">
                  <motion.div
                    initial={reducedMotion ? false : { width: 0 }}
                    animate={{ width: `${Math.max(ratio, isOutOfStock ? 0 : 4)}%` }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.5,
                      delay: reducedMotion ? 0 : 0.1 + idx * 0.04,
                      ease: [0.22, 1, 0.36, 1]
                    }}
                    className={`h-full rounded-full ${
                      isCritical
                        ? "bg-gradient-to-r from-danger-600 to-rose-400"
                        : "bg-gradient-to-r from-warning-700 to-amber-400"
                    }`}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </AnimatedCard>
  );
};
