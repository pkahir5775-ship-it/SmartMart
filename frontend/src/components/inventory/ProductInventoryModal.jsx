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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <h4 className="text-base font-bold text-slate-900">
                {detail.product.name}
              </h4>
              <p className="text-xs text-slate-500">
                SKU: {detail.product.sku} •{" "}
                {detail.product.categoryId?.name || "Uncategorized"}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-xs text-slate-500">Available / Min</p>
                <p className="text-sm font-bold text-slate-900">
                  {detail.product.totalStock} / {detail.product.minStockLevel}{" "}
                  {detail.product.unit}
                </p>
              </div>
              <StockStatusBadge status={detail.product.stockStatus} />
            </div>
          </div>

          {/* Batches */}
          <div>
            <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Boxes className="h-4 w-4 text-indigo-600" />
              <span>Inventory Batches ({detail.batches.length})</span>
            </div>
            {detail.batches.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 py-5 text-center text-xs text-slate-500">
                No stock batches recorded yet. Use Adjust Stock to add initial stock.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Batch No</th>
                      <th className="px-3 py-2.5 text-right">Qty</th>
                      <th className="px-3 py-2.5 text-right">Cost</th>
                      <th className="px-3 py-2.5">Expiry Date</th>
                      <th className="px-3 py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.batches.map((b) => (
                      <tr key={b._id}>
                        <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                          {b.batchNo}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {b.quantity}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-600">
                          {formatCurrency(b.purchasePrice)}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {b.expiryDate ? (
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                              {formatDate(b.expiryDate)}
                            </span>
                          ) : (
                            "No expiry"
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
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
            <p className="mb-2 text-sm font-semibold text-slate-800">
              Recent Stock Movements ({detail.recentMovements.length})
            </p>
            {detail.recentMovements.length === 0 ? (
              <p className="text-xs text-slate-500">No stock movements recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {detail.recentMovements.map((m) => (
                  <div
                    key={m._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold capitalize text-slate-800">
                        {m.movementType.replaceAll("_", " ")}
                      </span>
                      {m.reason && (
                        <span className="text-slate-500"> • {m.reason}</span>
                      )}
                      <p className="text-[11px] text-slate-400">
                        By {m.createdBy?.name || "System"} • {formatDate(m.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-bold ${
                          m.quantityDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </span>
                      <p className="text-[11px] text-slate-400">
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
