import { useCallback, useEffect, useState } from "react";
import { Boxes, CalendarClock } from "lucide-react";
import { getProductInventory } from "../../api/inventory.api";
import { formatDate } from "../../utils/formatDate";
import { formatCurrency } from "../../utils/formatCurrency";
import { Modal } from "../common/Modal";
import { Badge } from "../common/Badge";
import { LoadingState } from "../common/LoadingState";
import { ErrorState } from "../common/ErrorState";
import { StockStatusBadge } from "./StockStatusBadge";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

export const ProductInventoryModal = ({ productId, onClose }) => {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshInventory = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    productId
      ? [DASHBOARD_EVENTS.INVENTORY_CHANGED, DASHBOARD_EVENTS.PRODUCTS_CHANGED]
      : [],
    refreshInventory,
  );

  useEffect(() => {
    if (!productId) return undefined;
    let active = true;

    getProductInventory(productId)
      .then((res) => {
        if (active) {
          setDetail(res.data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Unable to load product inventory");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productId, refreshKey]);

  const isLoading = Boolean(productId) && (loading || (!detail && !error));

  return (
    <Modal
      isOpen={Boolean(productId)}
      onClose={() => {
        setDetail(null);
        setError("");
        onClose();
      }}
      title="Product Inventory & Batches"
      maxWidth="max-w-2xl"
    >
      {isLoading ? (
        <LoadingState label="Loading inventory details..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : detail ? (
        <div className="space-y-5">
          {/* Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-outline bg-surface-muted/70 p-4">
            <div>
              <h4 className="text-base font-bold text-content">
                {detail.product.name}
              </h4>
              <p className="text-xs text-content-muted">
                SKU: {detail.product.sku} •{" "}
                {detail.product.categoryId?.name || "Uncategorized"}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-xs text-content-muted">Available / Min</p>
                <p className="text-sm font-bold text-content tabular-nums">
                  {detail.product.totalStock} / {detail.product.minStockLevel}{" "}
                  {detail.product.unit}
                </p>
              </div>
              <StockStatusBadge status={detail.product.stockStatus} />
            </div>
          </div>

          {/* Batches */}
          <div>
            <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-content">
              <Boxes className="h-4 w-4 text-primary-600" />
              <span>Inventory Batches ({detail.batches.length})</span>
            </div>
            {detail.batches.length === 0 ? (
              <p className="rounded-card border border-dashed border-outline py-5 text-center text-xs text-content-muted">
                No stock batches recorded yet. Use Adjust Stock to add initial stock.
              </p>
            ) : (
              <div className="sm-table-wrap shadow-none">
                <table className="sm-table min-w-[460px] text-xs">
                  <thead>
                    <tr>
                      <th>Batch No</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Cost</th>
                      <th>Expiry Date</th>
                      <th className="text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.batches.map((b) => (
                      <tr key={b._id}>
                        <td className="font-mono font-semibold text-content">
                          {b.batchNo}
                        </td>
                        <td className="text-right font-semibold text-content tabular-nums">
                          {b.quantity}
                        </td>
                        <td className="text-right text-content-muted tabular-nums">
                          {formatCurrency(b.purchasePrice)}
                        </td>
                        <td className="text-content-muted">
                          {b.expiryDate ? (
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="h-3.5 w-3.5 text-neutral-400" />
                              {formatDate(b.expiryDate)}
                            </span>
                          ) : (
                            "No expiry"
                          )}
                        </td>
                        <td className="text-right">
                          <Badge tone={b.quantity > 0 ? "success" : "neutral"}>
                            {b.quantity > 0 ? b.status : "depleted"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Movements */}
          <div>
            <p className="mb-2 text-sm font-semibold text-content">
              Recent Stock Movements ({detail.recentMovements.length})
            </p>
            {detail.recentMovements.length === 0 ? (
              <p className="text-xs text-content-muted">No stock movements recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {detail.recentMovements.map((m) => (
                  <div
                    key={m._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-outline bg-surface px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold capitalize text-content">
                        {m.movementType.replaceAll("_", " ")}
                      </span>
                      {m.reason && (
                        <span className="text-content-muted"> • {m.reason}</span>
                      )}
                      <p className="text-[11px] text-content-muted">
                        By {m.createdBy?.name || "System"} • {formatDate(m.createdAt)}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <span
                        className={`font-bold ${
                          m.quantityDelta >= 0 ? "text-success-700" : "text-danger-700"
                        }`}
                      >
                        {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </span>
                      <p className="text-[11px] text-content-muted">
                        {m.previousStock} → {m.updatedStock}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
};
