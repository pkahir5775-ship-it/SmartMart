import { useCallback, useEffect, useState } from "react";
import { getGrnById } from "../../api/grn.api";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDate } from "../../utils/formatDate";
import { Modal } from "../common/Modal";
import { Badge } from "../common/Badge";
import { ErrorState } from "../common/ErrorState";
import { LoadingState } from "../common/LoadingState";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

export const GrnDetailModal = ({ grn, grnId, onClose }) => {
  const [result, setResult] = useState({
    key: "",
    grn: null,
    error: ""
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshGrn = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    grnId
      ? [
          DASHBOARD_EVENTS.GOODS_RECEIPTS_CHANGED,
          DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
          DASHBOARD_EVENTS.SUPPLIERS_CHANGED,
        ]
      : [],
    refreshGrn,
  );

  useEffect(() => {
    if (!grnId) return undefined;
    let active = true;
    getGrnById(grnId)
      .then((response) => {
        if (!active) return;
        setResult({
          key: grnId,
          grn: response.data.grn || null,
          error: response.data.grn
            ? ""
            : "This goods receipt is no longer available."
        });
      })
      .catch((requestError) => {
        if (!active) return;
        setResult({
          key: grnId,
          grn: null,
          error:
            requestError.status === 404
              ? "This goods receipt is no longer available."
              : requestError.message || "Unable to load goods receipt details."
        });
      });
    return () => {
      active = false;
    };
  }, [grnId, refreshKey]);

  const requestIsCurrent = result.key === grnId;
  const detail = requestIsCurrent ? result.grn : grn;
  const loading = Boolean(grnId) && !grn && !requestIsCurrent;
  const error = requestIsCurrent ? result.error : "";

  return (
    <Modal
      isOpen={Boolean(grn || grnId)}
      onClose={onClose}
      title="Goods Receipt Note (GRN)"
      maxWidth="max-w-3xl"
    >
      {loading ? (
        <LoadingState label="Loading goods receipt..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : detail && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 rounded-card border border-outline bg-surface-muted/70 p-4">
            <div>
              <p className="font-mono text-base font-bold text-content">
                {detail.grnNumber}
              </p>
              <p className="text-xs text-content-muted">
                PO: {detail.purchaseOrderId?.poNumber || "—"} • Supplier:{" "}
                {detail.supplierId?.name || "—"}
              </p>
              <p className="text-xs text-content-muted">
                Received on {formatDate(detail.receiptDate)} by{" "}
                {detail.receivedBy?.name || "Staff"}
              </p>
            </div>
            <Badge tone="success">+{detail.totalAcceptedQuantity} Accepted</Badge>
          </div>

          <div className="sm-table-wrap shadow-none">
            <table className="sm-table min-w-[520px] text-xs">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Batch</th>
                  <th className="text-right">Received</th>
                  <th className="text-right">Accepted</th>
                  <th className="text-right">Damaged</th>
                  <th>Expiry</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((item) => (
                  <tr key={`${item.sku}-${item.batchNo}`}>
                    <td>
                      <p className="font-semibold text-content">{item.productName}</p>
                      <p className="text-content-muted">{item.sku}</p>
                    </td>
                    <td className="font-mono">{item.batchNo}</td>
                    <td className="text-right tabular-nums">{item.receivedQuantity}</td>
                    <td className="text-right font-bold text-success-700 tabular-nums">
                      {item.acceptedQuantity}
                    </td>
                    <td className="text-right text-danger-700 tabular-nums">
                      {item.damagedQuantity}
                    </td>
                    <td>
                      {item.expiryDate ? formatDate(item.expiryDate) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-xs text-content-muted">{detail.notes || "No notes"}</span>
            <span className="font-bold text-content tabular-nums">
              Accepted Value: {formatCurrency(detail.totalAmount)}
            </span>
          </div>
        </div>
      )}
    </Modal>
  );
};
