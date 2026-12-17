import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2, Package } from "lucide-react";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { Select } from "../common/Select";
import { Button } from "../common/Button";

const MODE_OPTIONS = [
  { value: "add", label: "Add Stock (+)" },
  { value: "subtract", label: "Subtract Stock (-)" },
  { value: "set", label: "Set Exact Count (=)" }
];

const REASON_OPTIONS = [
  { value: "Physical stock count", label: "Physical stock count" },
  { value: "Damaged goods", label: "Damaged goods" },
  { value: "Expired products", label: "Expired products" },
  { value: "Missing stock", label: "Missing stock" },
  { value: "Correction", label: "Correction" },
  { value: "Other", label: "Other" }
];

const StockAdjustmentFormBody = ({
  product,
  onClose,
  onSubmit,
  submitting
}) => {
  const currentStock = product.totalStock ?? 0;

  const [mode, setMode] = useState("add");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("Physical stock count");
  const [notes, setNotes] = useState("");
  const [showBatchFields, setShowBatchFields] = useState(false);
  const [batchNo, setBatchNo] = useState("");
  const [manufacturingDate, setManufacturingDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");

  const numericQty = quantity === "" ? null : Number(quantity);

  let previewStock = currentStock;
  if (numericQty !== null && !Number.isNaN(numericQty)) {
    if (mode === "add") previewStock = currentStock + numericQty;
    else if (mode === "subtract") previewStock = currentStock - numericQty;
    else previewStock = numericQty;
  }

  const validate = () => {
    const next = {};
    if (
      quantity === "" ||
      Number.isNaN(Number(quantity)) ||
      !Number.isInteger(Number(quantity)) ||
      Number(quantity) < 0
    ) {
      next.quantity = "Enter a valid whole number (0 or more)";
    } else if (mode !== "set" && Number(quantity) < 1) {
      next.quantity = "Quantity must be at least 1";
    } else if (previewStock < 0) {
      next.quantity = `Cannot reduce below 0 (current stock: ${currentStock})`;
    } else if (previewStock === currentStock) {
      next.quantity = "Resulting stock is identical to current stock";
    }

    if (
      manufacturingDate &&
      expiryDate &&
      new Date(expiryDate) <= new Date(manufacturingDate)
    ) {
      next.expiryDate = "Expiry date must be after manufacturing date";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !validate()) return;

    setServerError("");
    try {
      await onSubmit({
        productId: product._id,
        mode,
        quantity: Number(quantity),
        reason,
        notes: notes.trim(),
        batchNo: batchNo.trim(),
        manufacturingDate,
        expiryDate
      });
    } catch (err) {
      setServerError(err.message || "Unable to adjust stock");
    }
  };

  return (
    <>
      {/* Product Context Header */}
      <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">
              {product.name}
            </p>
            <p className="text-xs text-slate-500">
              SKU: {product.sku} • Unit: {product.unit}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wide text-slate-400">
            Current
          </p>
          <p className="text-base font-bold text-slate-900">
            {currentStock} {product.unit}
          </p>
        </div>
      </div>

      {serverError && (
        <div
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="adjMode"
            label="Adjustment Mode *"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              if (errors.quantity) setErrors((p) => ({ ...p, quantity: "" }));
            }}
            options={MODE_OPTIONS}
          />
          <Input
            id="adjQuantity"
            type="number"
            min={mode === "set" ? "0" : "1"}
            step="1"
            label={mode === "set" ? "New Total Stock *" : "Quantity *"}
            placeholder="0"
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              if (errors.quantity) setErrors((p) => ({ ...p, quantity: "" }));
            }}
            error={errors.quantity}
          />
        </div>

        {/* Live Updated Stock Preview */}
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            previewStock < 0
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-indigo-200 bg-indigo-50/70 text-indigo-900"
          }`}
        >
          <span className="font-medium">Expected Resulting Stock</span>
          <div className="flex items-center gap-2 font-bold">
            <span>{currentStock}</span>
            <ArrowRight className="h-4 w-4" />
            <span>
              {previewStock} {product.unit}
            </span>
          </div>
        </div>

        <Select
          id="adjReason"
          label="Reason *"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          options={REASON_OPTIONS}
        />

        <div className="space-y-1.5">
          <label
            htmlFor="adjNotes"
            className="block text-sm font-medium text-slate-700"
          >
            Notes (Optional)
          </label>
          <textarea
            id="adjNotes"
            rows={2}
            placeholder="Add audit notes, invoice/challan reference, or damage remarks..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowBatchFields((prev) => !prev)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            {showBatchFields
              ? "− Hide batch & expiry details"
              : "+ Add optional batch & expiry details"}
          </button>

          {showBatchFields && (
            <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-3">
              <Input
                id="adjBatchNo"
                label="Batch No"
                placeholder="e.g., B-2026-01"
                value={batchNo}
                onChange={(e) => setBatchNo(e.target.value)}
              />
              <Input
                id="adjMfgDate"
                type="date"
                label="Mfg Date"
                value={manufacturingDate}
                onChange={(e) => setManufacturingDate(e.target.value)}
              />
              <Input
                id="adjExpiryDate"
                type="date"
                label="Expiry Date"
                value={expiryDate}
                onChange={(e) => {
                  setExpiryDate(e.target.value);
                  if (errors.expiryDate) setErrors((p) => ({ ...p, expiryDate: "" }));
                }}
                error={errors.expiryDate}
              />
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Updating Stock..." : "Confirm Adjustment"}
          </Button>
        </div>
      </form>
    </>
  );
};

export const StockAdjustmentModal = ({
  product,
  onClose,
  onSubmit,
  submitting = false
}) => {
  return (
    <Modal
      isOpen={Boolean(product)}
      onClose={submitting ? () => {} : onClose}
      title="Adjust Stock"
      maxWidth="max-w-lg"
    >
      {product && (
        <StockAdjustmentFormBody
          key={product._id}
          product={product}
          onClose={onClose}
          onSubmit={onSubmit}
          submitting={submitting}
        />
      )}
    </Modal>
  );
};
