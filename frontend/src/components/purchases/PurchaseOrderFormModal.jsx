import { useState } from "react";
import { AlertCircle, Loader2, Plus, Trash2 } from "lucide-react";
import { formatCurrency } from "../../utils/formatCurrency";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { Select } from "../common/Select";
import { Button } from "../common/Button";

const GST_OPTIONS = [
  { value: "0", label: "0%" },
  { value: "5", label: "5%" },
  { value: "12", label: "12%" },
  { value: "18", label: "18%" },
  { value: "28", label: "28%" }
];

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const buildEmptyLine = (products) => {
  const first = products[0];
  return {
    productId: first?._id || "",
    quantityOrdered: "1",
    unitCost: first ? String(first.costPrice ?? 0) : "0",
    taxRate: first ? String(first.gstRate ?? 0) : "0"
  };
};

const getInitialState = (initialPo, suppliers, products) => {
  if (initialPo) {
    return {
      supplierId: initialPo.supplierId?._id || initialPo.supplierId || "",
      expectedDeliveryDate: initialPo.expectedDeliveryDate
        ? String(initialPo.expectedDeliveryDate).slice(0, 10)
        : "",
      notes: initialPo.notes || "",
      items: (initialPo.items || []).map((item) => ({
        productId: item.productId?._id || item.productId,
        quantityOrdered: String(item.quantityOrdered),
        unitCost: String(item.unitCost),
        taxRate: String(item.taxRate ?? 0)
      }))
    };
  }

  return {
    supplierId: suppliers[0]?._id || "",
    expectedDeliveryDate: "",
    notes: "",
    items: products.length > 0 ? [buildEmptyLine(products)] : []
  };
};

const PurchaseOrderFormBody = ({
  onClose,
  onSubmit,
  suppliers,
  products,
  initialPo,
  submitting
}) => {
  const isEditing = Boolean(initialPo);
  const [form, setForm] = useState(() =>
    getInitialState(initialPo, suppliers, products)
  );
  const [errors, setErrors] = useState("");

  const activeSuppliers = suppliers.filter(
    (s) => s.isActive || s._id === form.supplierId
  );

  const productMap = new Map(products.map((p) => [p._id, p]));

  const updateLine = (index, field, value) => {
    setForm((prev) => {
      const nextItems = [...prev.items];
      const updated = { ...nextItems[index], [field]: value };

      if (field === "productId") {
        const selected = productMap.get(value);
        if (selected) {
          updated.unitCost = String(selected.costPrice ?? 0);
          updated.taxRate = String(selected.gstRate ?? 0);
        }
      }

      nextItems[index] = updated;
      return { ...prev, items: nextItems };
    });
    setErrors("");
  };

  const addLine = () => {
    const used = new Set(form.items.map((i) => i.productId));
    const nextProduct = products.find((p) => !used.has(p._id)) || products[0];
    if (!nextProduct) return;

    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: nextProduct._id,
          quantityOrdered: "1",
          unitCost: String(nextProduct.costPrice ?? 0),
          taxRate: String(nextProduct.gstRate ?? 0)
        }
      ]
    }));
  };

  const removeLine = (index) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const computedLines = form.items.map((line) => {
    const qty = Number(line.quantityOrdered) || 0;
    const cost = Number(line.unitCost) || 0;
    const tax = Number(line.taxRate) || 0;
    const lineSub = round2(qty * cost);
    const lineTax = round2((lineSub * tax) / 100);
    return {
      lineSubtotal: lineSub,
      lineTax,
      lineTotal: round2(lineSub + lineTax)
    };
  });
  const subtotal = round2(
    computedLines.reduce((sum, item) => sum + item.lineSubtotal, 0)
  );
  const taxAmount = round2(
    computedLines.reduce((sum, item) => sum + item.lineTax, 0)
  );
  const totalAmount = round2(subtotal + taxAmount);

  const validate = () => {
    if (!form.supplierId) {
      setErrors("Please select an active supplier.");
      return false;
    }
    if (form.items.length === 0) {
      setErrors("Add at least one product to the purchase order.");
      return false;
    }

    const seen = new Set();
    for (const item of form.items) {
      if (!item.productId) {
        setErrors("Select a product for every line item.");
        return false;
      }
      if (seen.has(item.productId)) {
        setErrors("Duplicate products are not allowed. Increase the quantity on one row.");
        return false;
      }
      seen.add(item.productId);

      const qty = Number(item.quantityOrdered);
      if (!Number.isInteger(qty) || qty < 1) {
        setErrors("Ordered quantity must be a whole number of at least 1.");
        return false;
      }
      const cost = Number(item.unitCost);
      if (Number.isNaN(cost) || cost < 0) {
        setErrors("Unit cost cannot be negative.");
        return false;
      }
    }

    setErrors("");
    return true;
  };

  const handleSave = async (status) => {
    if (submitting || !validate()) return;
    try {
      await onSubmit({
        supplierId: form.supplierId,
        expectedDeliveryDate: form.expectedDeliveryDate,
        notes: form.notes.trim(),
        status,
        items: form.items.map((item) => ({
          productId: item.productId,
          quantityOrdered: Number(item.quantityOrdered),
          unitCost: Number(item.unitCost),
          taxRate: Number(item.taxRate)
        }))
      });
    } catch (err) {
      setErrors(err.message || "Failed to save purchase order.");
    }
  };

  const supplierOptions = activeSuppliers.map((s) => ({
    value: s._id,
    label: s.companyName ? `${s.name} (${s.companyName})` : s.name
  }));

  const productOptions = products.map((p) => ({
    value: p._id,
    label: `${p.name} (${p.sku})`
  }));

  return (
    <div className="space-y-4">
      {errors && (
        <div
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errors}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          id="poSupplier"
          label="Supplier *"
          placeholder="Select supplier"
          value={form.supplierId}
          onChange={(e) => setForm((p) => ({ ...p, supplierId: e.target.value }))}
          options={supplierOptions}
        />
        <Input
          id="poExpectedDate"
          type="date"
          label="Expected Delivery Date"
          value={form.expectedDeliveryDate}
          onChange={(e) =>
            setForm((p) => ({ ...p, expectedDeliveryDate: e.target.value }))
          }
        />
      </div>

      {/* Line Items */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-800">
            Order Items ({form.items.length})
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addLine}
            disabled={products.length === 0}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Item
          </Button>
        </div>

        {products.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 py-5 text-center text-xs text-slate-500">
            No products available yet. Create products first before placing a purchase order.
          </p>
        ) : (
          <div className="space-y-2.5">
            {form.items.map((line, index) => (
              <div
                key={index}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-5">
                  <Select
                    label="Product"
                    value={line.productId}
                    onChange={(e) => updateLine(index, "productId", e.target.value)}
                    options={productOptions}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    label="Qty"
                    value={line.quantityOrdered}
                    onChange={(e) =>
                      updateLine(index, "quantityOrdered", e.target.value)
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    label="Unit Cost (₹)"
                    value={line.unitCost}
                    onChange={(e) => updateLine(index, "unitCost", e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Select
                    label="GST %"
                    value={line.taxRate}
                    onChange={(e) => updateLine(index, "taxRate", e.target.value)}
                    options={GST_OPTIONS}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                  <span className="text-xs font-bold text-slate-800 sm:hidden">
                    {formatCurrency(computedLines[index]?.lineTotal || 0)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLine(index)}
                    disabled={form.items.length === 1}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    title="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Totals Summary */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
        <div className="flex justify-between text-slate-600">
          <span>Subtotal</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        <div className="mt-1.5 flex justify-between text-slate-600">
          <span>Tax Total</span>
          <span>{formatCurrency(taxAmount)}</span>
        </div>
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
          <span>Grand Total</span>
          <span className="text-indigo-700">{formatCurrency(totalAmount)}</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="poNotes" className="block text-sm font-medium text-slate-700">
          Notes (Optional)
        </label>
        <textarea
          id="poNotes"
          rows={2}
          placeholder="Delivery instructions or supplier notes..."
          value={form.notes}
          onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="secondary"
          onClick={() => handleSave("draft")}
          disabled={submitting}
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isEditing ? "Save Draft" : "Save as Draft"}
        </Button>
        {!isEditing && (
          <Button onClick={() => handleSave("approved")} disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create &amp; Approve
          </Button>
        )}
      </div>
    </div>
  );
};

export const PurchaseOrderFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  suppliers = [],
  products = [],
  initialPo = null,
  submitting = false
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title={initialPo ? `Edit Draft ${initialPo.poNumber}` : "Create Purchase Order"}
      maxWidth="max-w-4xl"
    >
      {isOpen && (
        <PurchaseOrderFormBody
          key={initialPo?._id || "new-po"}
          onClose={onClose}
          onSubmit={onSubmit}
          suppliers={suppliers}
          products={products}
          initialPo={initialPo}
          submitting={submitting}
        />
      )}
    </Modal>
  );
};
