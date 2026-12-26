import { useState } from "react";
import { Clock, Play, RotateCw, Trash2 } from "lucide-react";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { LoadingState } from "../common/LoadingState";
import { Modal } from "../common/Modal";

export const HeldBillsModal = ({
  isOpen,
  onClose,
  heldBills = [],
  loading = false,
  error = "",
  onRefresh,
  onResume,
  onDelete,
  currentCartCount = 0
}) => {
  const [busyState, setBusyState] = useState({ id: null, action: null });
  const [actionError, setActionError] = useState("");
  const [confirmResumeBill, setConfirmResumeBill] = useState(null);
  const [confirmDeleteBill, setConfirmDeleteBill] = useState(null);

  const isBusy = busyState.id !== null;

  const handleClose = () => {
    if (isBusy) return;
    setActionError("");
    setConfirmResumeBill(null);
    setConfirmDeleteBill(null);
    onClose();
  };

  const executeResume = async (bill) => {
    if (isBusy) return;
    setActionError("");
    setBusyState({ id: bill._id, action: "resume" });
    try {
      await onResume(bill._id);
      setConfirmResumeBill(null);
    } catch (err) {
      setActionError(err.message || "Unable to resume this held bill.");
      setConfirmResumeBill(null);
    } finally {
      setBusyState({ id: null, action: null });
    }
  };

  const handleResumeClick = (bill) => {
    if (isBusy) return;
    if (currentCartCount > 0) {
      setConfirmResumeBill(bill);
      return;
    }
    executeResume(bill);
  };

  const executeDelete = async () => {
    if (!confirmDeleteBill || isBusy) return;
    setActionError("");
    setBusyState({ id: confirmDeleteBill._id, action: "delete" });
    try {
      await onDelete(confirmDeleteBill._id);
      setConfirmDeleteBill(null);
    } catch (err) {
      setActionError(err.message || "Unable to cancel this held bill.");
      setConfirmDeleteBill(null);
    } finally {
      setBusyState({ id: null, action: null });
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={`Held Bills (${heldBills.length})`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-muted">
            <p>
              Only bills placed on hold by your account are shown here. Product
              prices and stock are revalidated on resume.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={loading || isBusy}
            >
              <RotateCw className={`h-3.5 w-3.5 text-primary-700 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} />
              Refresh
            </Button>
          </div>

          {actionError && (
            <p
              className="rounded-card border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700"
              role="alert"
            >
              {actionError}
            </p>
          )}

          {loading && heldBills.length === 0 ? (
            <LoadingState label="Loading held bills..." />
          ) : error && heldBills.length === 0 ? (
            <ErrorState message={error} onRetry={onRefresh} />
          ) : heldBills.length === 0 ? (
            <EmptyState
              title="No held bills"
              description="Use Hold in the POS cart to temporarily save a bill and serve the next customer."
            />
          ) : (
            <ul className="no-scrollbar max-h-[58vh] space-y-3 overflow-y-auto overscroll-contain pr-1">
              {heldBills.map((bill) => {
                const totalQuantity = (bill.items || []).reduce(
                  (sum, item) => sum + (Number(item.quantity) || 0),
                  0
                );
                const previewItems = (bill.items || [])
                  .slice(0, 3)
                  .map((item) => `${item.productName} × ${item.quantity}`)
                  .join(", ");
                const extraCount = Math.max(0, (bill.items || []).length - 3);
                const resumingThis =
                  busyState.id === bill._id && busyState.action === "resume";
                const deletingThis =
                  busyState.id === bill._id && busyState.action === "delete";

                return (
                  <li
                    key={bill._id}
                    className="rounded-card border border-outline bg-neutral-50/70 p-4 transition-colors hover:border-primary-200 hover:bg-surface"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-content">
                            {bill.holdNumber}
                          </span>
                          <Badge tone="info">
                            {totalQuantity} item{totalQuantity === 1 ? "" : "s"}
                          </Badge>
                          {bill.discount && bill.discount.type !== "none" && (
                            <Badge tone="success">
                              Discount{" "}
                              {bill.discount.type === "percentage"
                                ? `${bill.discount.value}%`
                                : formatCurrency(bill.discount.value)}
                            </Badge>
                          )}
                        </div>

                        <p className="flex items-center gap-1.5 text-xs text-content-muted">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          Held on {formatDateTime(bill.createdAt)}
                        </p>

                        {bill.note && (
                          <p className="text-xs font-medium text-neutral-700">
                            Note: {bill.note}
                          </p>
                        )}

                        <p className="line-clamp-2 text-xs text-neutral-600">
                          {previewItems}
                          {extraCount > 0 ? ` +${extraCount} more` : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-3 border-t border-outline pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                        <div className="text-left sm:text-right">
                          <p className="text-[11px] uppercase tracking-wide text-neutral-500">
                            Est. Total
                          </p>
                          <p className="text-base font-semibold text-content">
                            {formatCurrency(bill.estimatedTotal)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirmDeleteBill(bill)}
                            disabled={isBusy}
                            aria-label={`Cancel ${bill.holdNumber}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-danger-700" />
                            {deletingThis ? "Cancelling…" : "Delete"}
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleResumeClick(bill)}
                            disabled={isBusy}
                          >
                            <Play className="h-3.5 w-3.5" />
                            {resumingThis ? "Resuming…" : "Resume"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmResumeBill)}
        onClose={() => setConfirmResumeBill(null)}
        onConfirm={() => executeResume(confirmResumeBill)}
        title="Replace current cart?"
        message={`Your active cart currently has ${currentCartCount} item${currentCartCount === 1 ? "" : "s"}. Resuming ${confirmResumeBill?.holdNumber || "this bill"} will replace the active cart.`}
        confirmLabel="Replace & resume"
        confirmVariant="primary"
        loading={
          Boolean(confirmResumeBill) &&
          busyState.id === confirmResumeBill?._id &&
          busyState.action === "resume"
        }
      />

      <ConfirmDialog
        isOpen={Boolean(confirmDeleteBill)}
        onClose={() => setConfirmDeleteBill(null)}
        onConfirm={executeDelete}
        title="Cancel held bill?"
        message={`Remove ${confirmDeleteBill?.holdNumber || "this held bill"} permanently from your held bills list?`}
        confirmLabel="Delete held bill"
        confirmVariant="danger"
        loading={
          Boolean(confirmDeleteBill) &&
          busyState.id === confirmDeleteBill?._id &&
          busyState.action === "delete"
        }
      />
    </>
  );
};
