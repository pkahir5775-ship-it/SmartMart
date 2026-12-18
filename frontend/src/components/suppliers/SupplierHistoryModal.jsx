import { useCallback, useEffect, useState } from "react";
import { Mail, MapPin, Phone, Truck } from "lucide-react";
import { getSupplierHistory } from "../../api/supplier.api";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDate } from "../../utils/formatDate";
import { Modal } from "../common/Modal";
import { Badge } from "../common/Badge";
import { LoadingState } from "../common/LoadingState";
import { ErrorState } from "../common/ErrorState";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const PO_BADGE_TONES = {
  draft: "neutral",
  pending: "warning",
  approved: "info",
  partially_received: "warning",
  received: "success",
  cancelled: "danger"
};

export const SupplierHistoryModal = ({ supplierId, onClose }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshHistory = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    supplierId
      ? [
          DASHBOARD_EVENTS.SUPPLIERS_CHANGED,
          DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
          DASHBOARD_EVENTS.GOODS_RECEIPTS_CHANGED,
          DASHBOARD_EVENTS.SUPPLIER_PAYMENTS_CHANGED,
        ]
      : [],
    refreshHistory,
  );

  useEffect(() => {
    if (!supplierId) return undefined;
    let active = true;
    getSupplierHistory(supplierId)
      .then((res) => {
        if (active) {
          setData(res.data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load supplier details.");
      });
    return () => {
      active = false;
    };
  }, [supplierId, refreshKey]);

  const loading = Boolean(supplierId) && !data && !error;

  return (
    <Modal
      isOpen={Boolean(supplierId)}
      onClose={() => {
        setData(null);
        setError("");
        onClose();
      }}
      title="Supplier Details & Purchase History"
      maxWidth="max-w-2xl"
    >
      {loading ? (
        <LoadingState label="Loading supplier history..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : data ? (
        <div className="space-y-5">
          {/* Supplier Profile */}
          <div className="rounded-card border border-outline bg-surface-muted/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-content">
                    {data.supplier.name}
                  </h4>
                  <p className="text-xs text-content-muted">
                    {data.supplier.companyName || data.supplier.contactPerson}
                    {data.supplier.gstin ? ` • GSTIN: ${data.supplier.gstin}` : ""}
                  </p>
                </div>
              </div>
              <Badge tone={data.supplier.isActive ? "success" : "neutral"}>
                {data.supplier.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-content-muted sm:grid-cols-3">
              <span className="inline-flex items-center gap-1.5 break-all">
                <Mail className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                {data.supplier.email}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                {data.supplier.phone}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                {[data.supplier.city, data.supplier.state].filter(Boolean).join(", ") ||
                  "—"}
              </span>
            </div>
          </div>

          {/* Purchase Summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Purchase Orders</p>
              <p className="mt-1 text-lg font-bold text-content tabular-nums">
                {data.summary.totalOrders}
              </p>
            </div>
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">GRN Receipts</p>
              <p className="mt-1 text-lg font-bold text-content tabular-nums">
                {data.summary.totalReceipts}
              </p>
            </div>
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Purchase Total</p>
              <p className="mt-1 text-base font-bold text-primary-700 tabular-nums">
                {formatCurrency(data.summary.totalPurchaseAmount)}
              </p>
            </div>
          </div>

          {/* Purchase Orders List */}
          <div>
            <p className="mb-2 text-sm font-semibold text-content">
              Recent Purchase Orders
            </p>
            {data.purchaseOrders.length === 0 ? (
              <p className="rounded-card border border-dashed border-outline py-4 text-center text-xs text-content-muted">
                No purchase orders placed with this supplier yet.
              </p>
            ) : (
              <div className="space-y-2">
                {data.purchaseOrders.map((po) => (
                  <div
                    key={po._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-outline px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-content">
                        {po.poNumber}
                      </span>
                      <span className="ml-2 text-content-muted">
                        {formatDate(po.orderDate)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-content tabular-nums">
                        {formatCurrency(po.totalAmount)}
                      </span>
                      <Badge tone={PO_BADGE_TONES[po.status] || "neutral"}>
                        {po.status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* GRNs List */}
          <div>
            <p className="mb-2 text-sm font-semibold text-content">
              Goods Received Notes (GRNs)
            </p>
            {data.goodsReceipts.length === 0 ? (
              <p className="rounded-card border border-dashed border-outline py-4 text-center text-xs text-content-muted">
                No goods receipts recorded for this supplier yet.
              </p>
            ) : (
              <div className="space-y-2">
                {data.goodsReceipts.map((grn) => (
                  <div
                    key={grn._id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-outline px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-content">
                        {grn.grnNumber}
                      </span>
                      <span className="ml-2 text-content-muted">
                        PO: {grn.purchaseOrderId?.poNumber || "—"} •{" "}
                        {formatDate(grn.receiptDate)}
                      </span>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="font-semibold text-success-700">
                        +{grn.totalAcceptedQuantity} accepted
                      </span>
                      <span className="ml-2 text-content-muted">
                        ({formatCurrency(grn.totalAmount)})
                      </span>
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
