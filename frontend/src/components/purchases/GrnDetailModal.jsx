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
          <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <p className="font-mono text-base font-bold text-slate-900">
                {detail.grnNumber}
              </p>
              <p className="text-xs text-slate-500">
                PO: {detail.purchaseOrderId?.poNumber || "—"} • Supplier:{" "}
                {detail.supplierId?.name || "—"}
              </p>
              <p className="text-xs text-slate-500">
                Received on {formatDate(detail.receiptDate)} by{" "}
                {detail.receivedBy?.name || "Staff"}
              </p>
            </div>
            <Badge tone="success">+{detail.totalAcceptedQuantity} Accepted</Badge>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5">Batch</th>
                  <th className="px-3 py-2.5 text-right">Received</th>
                  <th className="px-3 py-2.5 text-right">Accepted</th>
                  <th className="px-3 py-2.5 text-right">Damaged</th>
                  <th className="px-3 py-2.5">Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.items.map((item) => (
                  <tr key={`${item.sku}-${item.batchNo}`}>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-slate-900">{item.productName}</p>
                      <p className="text-slate-400">{item.sku}</p>
                    </td>
                    <td className="px-3 py-2 font-mono">{item.batchNo}</td>
                    <td className="px-3 py-2 text-right">{item.receivedQuantity}</td>
                    <td className="px-3 py-2 text-right font-bold text-emerald-700">
                      {item.acceptedQuantity}
                    </td>
                    <td className="px-3 py-2 text-right text-rose-600">
                      {item.damagedQuantity}
                    </td>
                    <td className="px-3 py-2">
                      {item.expiryDate ? formatDate(item.expiryDate) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-xs text-slate-500">{detail.notes || "No notes"}</span>
            <span className="font-bold text-slate-900">
              Accepted Value: {formatCurrency(detail.totalAmount)}
            </span>
          </div>
        </div>
      )}
    </Modal>
  );
};
