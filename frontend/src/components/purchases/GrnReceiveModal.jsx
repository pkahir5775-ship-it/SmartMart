import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";

const getInitialLines = (po) =>
  (po.items || [])
    .map((item) => {
      const remaining = item.quantityOrdered - item.quantityReceived;
      return {
        productId: item.productId?._id || item.productId,
        productName: item.productName,
        sku: item.sku,
        orderedQuantity: item.quantityOrdered,
        previouslyReceived: item.quantityReceived,
        remainingQuantity: remaining,
        receivedQuantity: remaining > 0 ? String(remaining) : "0",
        acceptedQuantity: remaining > 0 ? String(remaining) : "0",
        damagedQuantity: "0",
        batchNo: "",
        expiryDate: ""
      };
    })
    .filter((line) => line.remainingQuantity > 0);

const GrnReceiveBody = ({ po, onClose, onSubmit, submitting }) => {
  const [lines, setLines] = useState(() => getInitialLines(po));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const updateLine = (index, field, value) => {
    setLines((prev) => {
      const next = [...prev];
      const current = { ...next[index], [field]: value };

      if (field === "receivedQuantity") {
        const recNum = Number(value);
        if (!Number.isNaN(recNum) && recNum >= 0) {
          const dmg = Math.min(Number(current.damagedQuantity) || 0, recNum);
          current.damagedQuantity = String(dmg);
          current.acceptedQuantity = String(recNum - dmg);
        }
      } else if (field === "damagedQuantity") {
        const recNum = Number(current.receivedQuantity) || 0;
        const dmgNum = Math.max(0, Math.min(Number(value) || 0, recNum));
        current.acceptedQuantity = String(recNum - dmgNum);
      } else if (field === "acceptedQuantity") {
        const recNum = Number(current.receivedQuantity) || 0;
        const accNum = Math.max(0, Math.min(Number(value) || 0, recNum));
        current.damagedQuantity = String(recNum - accNum);
      }

      next[index] = current;
      return next;
    });
    setError("");
  };

  const activeLinesToSubmit = lines.filter((l) => Number(l.receivedQuantity) > 0);

  const willBeFull = lines.every(
    (l) => Number(l.receivedQuantity || 0) >= l.remainingQuantity
  );
  const projectedStatus =
    activeLinesToSubmit.length === 0
      ? po.status
      : willBeFull
        ? "Received (Completed)"
        : "Partially Received";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    if (activeLinesToSubmit.length === 0) {
      setError("Enter a received quantity of at least 1 for at least one item.");
      return;
    }

    for (const l of activeLinesToSubmit) {
      const rec = Number(l.receivedQuantity);
      const acc = Number(l.acceptedQuantity);
      const dmg = Number(l.damagedQuantity);

      if (!Number.isInteger(rec) || rec < 1) {
        setError(`Invalid received quantity for ${l.productName}.`);
        return;
      }
      if (rec > l.remainingQuantity) {
        setError(
          `Received quantity (${rec}) exceeds remaining (${l.remainingQuantity}) for ${l.productName}.`
        );
        return;
      }
      if (acc + dmg !== rec) {
        setError(
          `Accepted + Damaged must equal Received quantity for ${l.productName}.`
        );
        return;
      }
    }

    setError("");
    try {
      await onSubmit({
        purchaseOrderId: po._id,
        notes: notes.trim(),
        items: activeLinesToSubmit.map((l) => ({
          productId: l.productId,
          receivedQuantity: Number(l.receivedQuantity),
          acceptedQuantity: Number(l.acceptedQuantity),
          damagedQuantity: Number(l.damagedQuantity),
          batchNo: l.batchNo.trim(),
          expiryDate: l.expiryDate
        }))
      });
    } catch (err) {
      setError(err.message || "Failed to record goods receipt.");
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
        <div>
          <p className="font-mono font-bold text-slate-900">{po.poNumber}</p>
          <p className="text-xs text-slate-500">
            Supplier: {po.supplierId?.name || "—"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wide text-slate-400">
            Projected PO Status
          </p>
          <Badge tone={willBeFull ? "success" : "warning"}>{projectedStatus}</Badge>
        </div>
      </div>

      {error && (
        <div
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="space-y-3">
        {lines.map((line, index) => (
          <div
            key={line.productId}
            className="rounded-xl border border-slate-200 bg-white p-3.5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {line.productName}
                </p>
                <p className="text-xs text-slate-500">
                  SKU: {line.sku} • Ordered: {line.orderedQuantity} • Previously
                  Received: {line.previouslyReceived} •{" "}
                  <span className="font-semibold text-indigo-700">
                    Remaining: {line.remainingQuantity}
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <Input
                type="number"
                min="0"
                max={line.remainingQuantity}
                step="1"
                label="Received Qty"
                value={line.receivedQuantity}
                onChange={(e) =>
                  updateLine(index, "receivedQuantity", e.target.value)
                }
              />
              <Input
                type="number"
                min="0"
                max={line.receivedQuantity}
                step="1"
                label="Accepted (→ Stock)"
                value={line.acceptedQuantity}
                onChange={(e) =>
                  updateLine(index, "acceptedQuantity", e.target.value)
                }
              />
              <Input
                type="number"
                min="0"
                max={line.receivedQuantity}
                step="1"
                label="Damaged"
                value={line.damagedQuantity}
                onChange={(e) =>
                  updateLine(index, "damagedQuantity", e.target.value)
                }
              />
              <Input
                label="Batch No (Optional)"
                placeholder="Auto GRN"
                value={line.batchNo}
                onChange={(e) => updateLine(index, "batchNo", e.target.value)}
              />
              <Input
                type="date"
                label="Expiry Date"
                value={line.expiryDate}
                onChange={(e) => updateLine(index, "expiryDate", e.target.value)}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="grnNotes" className="block text-sm font-medium text-slate-700">
          Receiving Notes (Optional)
        </label>
        <textarea
          id="grnNotes"
          rows={2}
          placeholder="Challan/invoice number, package condition, or remarks..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? "Recording GRN..." : "Submit GRN & Update Stock"}
        </Button>
      </div>
    </form>
  );
};

export const GrnReceiveModal = ({
  purchaseOrder,
  onClose,
  onSubmit,
  submitting = false
}) => {
  return (
    <Modal
      isOpen={Boolean(purchaseOrder)}
      onClose={submitting ? () => {} : onClose}
      title="Receive Goods (GRN)"
      maxWidth="max-w-4xl"
    >
      {purchaseOrder && (
        <GrnReceiveBody
          key={purchaseOrder._id}
          po={purchaseOrder}
          onClose={onClose}
          onSubmit={onSubmit}
          submitting={submitting}
        />
      )}
    </Modal>
  );
};
