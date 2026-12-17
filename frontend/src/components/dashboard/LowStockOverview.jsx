import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { AnimatedCard } from "../motion/AnimatedCard";
import { Badge } from "../common/Badge";
import { LoadingState } from "../common/LoadingState";

export const LowStockOverview = ({ items = [], loading = false }) => {
  return (
    <AnimatedCard delay={0.2} className="flex h-full flex-col">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-content">
              Low Stock Overview
            </h2>
            <Badge tone="info">Live</Badge>
          </div>
          <p className="mt-0.5 text-xs text-content-muted">
            Products at or below minimum stock threshold.
          </p>
        </div>

        <Link
          to="/inventory"
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-control px-2.5 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          Inventory
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <LoadingState label="Checking stock levels..." />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-control border border-dashed border-outline bg-surface-muted px-4 py-8 text-center">
          <CheckCircle2 className="mb-2 h-6 w-6 text-success-600" aria-hidden="true" />
          <p className="text-sm font-semibold text-content">
            All stock levels healthy
          </p>
          <p className="mt-1 text-xs text-content-muted">
            No active products are currently below their minimum threshold.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const currentStock = item.totalStock ?? 0;
            const threshold = item.minStockLevel || 1;
            const ratio = Math.min(100, Math.round((currentStock / threshold) * 100));
            const isOutOfStock = currentStock <= 0;
            const isCritical = isOutOfStock || ratio <= 30;

            return (
              <div
                key={item._id}
                className="rounded-control border border-outline bg-surface-muted/70 p-3.5 transition-colors hover:bg-surface-muted"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-content">
                      {item.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-content-muted">
                      {item.sku} • {item.categoryId?.name || "Uncategorized"}
                    </p>
                  </div>

                  <Badge tone={isCritical ? "danger" : "warning"}>
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    {currentStock} / {item.minStockLevel}
                  </Badge>
                </div>

                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isCritical ? "bg-danger-600" : "bg-warning-700"
                    }`}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AnimatedCard>
  );
};
