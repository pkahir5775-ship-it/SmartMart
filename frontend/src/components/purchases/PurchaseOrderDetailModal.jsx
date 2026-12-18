import { useCallback, useEffect, useState } from "react";
import { getPurchaseOrderById } from "../../api/purchase.api";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDate } from "../../utils/formatDate";
import { Modal } from "../common/Modal";
import { LoadingState } from "../common/LoadingState";
import { ErrorState } from "../common/ErrorState";
import { Button } from "../common/Button";
import { PoStatusBadge } from "./PoStatusBadge";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

export const PurchaseOrderDetailModal = ({
  purchaseOrderId,
  onClose,
  onReceiveGoods
}) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshOrder = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    purchaseOrderId
      ? [
          DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
          DASHBOARD_EVENTS.GOODS_RECEIPTS_CHANGED,
          DASHBOARD_EVENTS.SUPPLIER_PAYMENTS_CHANGED,
          DASHBOARD_EVENTS.SUPPLIERS_CHANGED,
        ]
      : [],
    refreshOrder,
  );

  useEffect(() => {
    if (!purchaseOrderId) return undefined;
    let active = true;
    getPurchaseOrderById(purchaseOrderId)
      .then((res) => {
        if (active) {
          setData(res.data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load purchase order.");
      });
    return () => {
      active = false;
    };
  }, [purchaseOrderId, refreshKey]);

  const loading = Boolean(purchaseOrderId) && !data && !error;
  const po = data?.purchaseOrder;

  return (
    <Modal
      isOpen={Boolean(purchaseOrderId)}
      onClose={() => {
        setData(null);
        setError("");
        onClose();
      }}
      title="Purchase Order Details"
      maxWidth="max-w-3xl"
    >
      {loading ? (
        <LoadingState label="Loading purchase order..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : po ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-outline bg-surface-muted/70 p-4">
            <div>
              <p className="font-mono text-base font-bold text-content">
                {po.poNumber}
              </p>
              <p className="text-xs text-content-muted">
                Supplier: {po.supplierId?.name} • Ordered: {formatDate(po.orderDate)}
              </p>
              {po.expectedDeliveryDate && (
                <p className="text-xs text-content-muted">
                  Expected Delivery: {formatDate(po.expectedDeliveryDate)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <PoStatusBadge status={po.status} />
              {["approved", "partially_received"].includes(po.status) &&
                onReceiveGoods && (
                  <Button
                    size="sm"
                    onClick={() => {
                      onClose();
                      onReceiveGoods(po);
                    }}
                  >
                    Receive Goods
                  </Button>
                )}
            </div>
          </div>

          {/* Items */}
          <div className="sm-table-wrap shadow-none">
            <table className="sm-table text-xs">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="text-right">Ordered</th>
                  <th className="text-right">Received</th>
                  <th className="text-right">Unit Cost</th>
                  <th className="text-right">GST</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {po.items.map((item) => (
                  <tr key={item.sku}>
                    <td>
                      <p className="font-semibold text-content">{item.productName}</p>
                      <p className="text-content-muted">{item.sku}</p>
                    </td>
                    <td className="text-right font-semibold tabular-nums">
                      {item.quantityOrdered}
                    </td>
                    <td className="text-right font-semibold text-primary-700 tabular-nums">
                      {item.quantityReceived}
                    </td>
                    <td className="text-right tabular-nums">
                      {formatCurrency(item.unitCost)}
                    </td>
                    <td className="text-right tabular-nums">{item.taxRate}%</td>
                    <td className="text-right font-bold text-content tabular-nums">
                      {formatCurrency(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-end gap-1 text-sm tabular-nums">
            <p className="text-content-muted">Subtotal: {formatCurrency(po.subtotal)}</p>
            <p className="text-content-muted">Tax: {formatCurrency(po.taxAmount)}</p>
            <p className="text-base font-bold text-primary-700">
              Total: {formatCurrency(po.totalAmount)}
            </p>
          </div>

          {/* Linked GRNs */}
          <div>
            <p className="mb-2 text-sm font-semibold text-content">
              Goods Receipts ({data.goodsReceipts.length})
            </p>
            {data.goodsReceipts.length === 0 ? (
              <p className="text-xs text-content-muted">No goods received yet for this PO.</p>
            ) : (
              <div className="space-y-2">
                {data.goodsReceipts.map((grn) => (
                  <div
                    key={grn._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-outline bg-surface px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-content">
                        {grn.grnNumber}
                      </span>
                      <span className="ml-2 text-content-muted">
                        {formatDate(grn.receiptDate)} • By {grn.receivedBy?.name || "Staff"}
                      </span>
                    </div>
                    <span className="font-semibold text-success-700 tabular-nums">
                      +{grn.totalAcceptedQuantity} accepted
                      {grn.totalDamagedQuantity > 0
                        ? `, ${grn.totalDamagedQuantity} damaged`
                        : ""}
                    </span>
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
