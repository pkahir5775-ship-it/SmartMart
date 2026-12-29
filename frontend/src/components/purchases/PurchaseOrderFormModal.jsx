import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { getProducts } from "../../api/product.api";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { NoticeBanner } from "../common/NoticeBanner";
import { Select } from "../common/Select";
import { Button } from "../common/Button";
import {
  GST_RATE_VALIDATION_MESSAGE,
  isValidGstRate
} from "../../constants/gstRates";

const PRODUCT_SEARCH_LIMIT = 8;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const getInitialState = (initialPo, suppliers) => {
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
        taxRate: String(item.taxRate ?? "")
      }))
    };
  }

  return {
    supplierId: suppliers[0]?._id || "",
    expectedDeliveryDate: "",
    notes: "",
    items: []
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
    getInitialState(initialPo, suppliers)
  );
  const [errors, setErrors] = useState("");
  const [taxRateErrorIndex, setTaxRateErrorIndex] = useState(null);
  const [isProductSearchOpen, setIsProductSearchOpen] = useState(!initialPo);
  const [productSearch, setProductSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchNotice, setSearchNotice] = useState("");
  const [searchedProducts, setSearchedProducts] = useState(() => new Map());
  const [focusTarget, setFocusTarget] = useState(null);
  const [highlightedProductId, setHighlightedProductId] = useState(null);
  const searchRequestRef = useRef(null);
  const productSearchInputRef = useRef(null);
  const quantityInputRefs = useRef(new Map());
  const debouncedSearch = useDebounce(productSearch, 300).trim();

  const activeSuppliers = suppliers.filter(
    (s) => s.isActive || s._id === form.supplierId
  );

  const productMap = useMemo(() => {
    const map = new Map(products.map((product) => [product._id, product]));
    for (const [productId, product] of searchedProducts) {
      map.set(productId, product);
    }
    return map;
  }, [products, searchedProducts]);
  const availableProducts = useMemo(
    () => [...productMap.values()],
    [productMap]
  );

  useEffect(() => {
    if (!debouncedSearch) return undefined;

    let active = true;
    const controller = new AbortController();
    searchRequestRef.current = controller;

    getProducts(
      {
        search: debouncedSearch,
        isActive: "true",
        page: 1,
        limit: PRODUCT_SEARCH_LIMIT,
        sortBy: "name",
        sortOrder: "asc"
      },
      { signal: controller.signal }
    )
      .then((response) => {
        if (!active || controller.signal.aborted) return;
        const resultProducts = response?.data?.products;
        setSearchResults(Array.isArray(resultProducts) ? resultProducts : []);
      })
      .catch((error) => {
        if (!active || controller.signal.aborted) return;
        setSearchResults([]);
        setSearchError(error.message || "Unable to search products.");
      })
      .finally(() => {
        if (active && searchRequestRef.current === controller) {
          searchRequestRef.current = null;
          setSearchLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
      if (searchRequestRef.current === controller) {
        searchRequestRef.current = null;
      }
    };
  }, [debouncedSearch]);

  useEffect(() => {
    if (!focusTarget) return undefined;

    const input = quantityInputRefs.current.get(focusTarget.productId);
    if (!input) return undefined;

    input.scrollIntoView?.({ block: "nearest", behavior: "auto" });
    input.focus({ preventScroll: true });
    setHighlightedProductId(focusTarget.productId);
    const timer = window.setTimeout(() => {
      setHighlightedProductId((current) =>
        current === focusTarget.productId ? null : current
      );
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [focusTarget]);

  useEffect(() => {
    if (!isProductSearchOpen || form.items.length === 0) return;
    productSearchInputRef.current?.focus({ preventScroll: true });
  }, [isProductSearchOpen, form.items.length]);

  const handleProductSearchChange = (event) => {
    const value = event.target.value;
    searchRequestRef.current?.abort();
    searchRequestRef.current = null;
    setProductSearch(value);
    setSearchResults([]);
    setSearchError("");
    setSearchNotice("");
    setSearchLoading(Boolean(value.trim()));
  };

  const resetProductSearch = () => {
    searchRequestRef.current?.abort();
    searchRequestRef.current = null;
    setProductSearch("");
    setSearchResults([]);
    setSearchError("");
    setSearchNotice("");
    setSearchLoading(false);
  };

  const openProductSearch = () => {
    resetProductSearch();
    setIsProductSearchOpen(true);
  };

  const closeProductSearch = () => {
    resetProductSearch();
    setIsProductSearchOpen(false);
  };

  const focusProductQuantity = (productId) => {
    setFocusTarget({ productId });
  };

  const addSearchProduct = (product) => {
    if (!product?._id) {
      setSearchError("Unable to add this product. Please try again.");
      return;
    }

    const existingLine = form.items.find(
      (item) => item.productId === product._id
    );

    if (existingLine) {
      setSearchNotice(
        `${product.name} is already in this purchase order. Update its quantity on the highlighted line.`
      );
      focusProductQuantity(product._id);
      return;
    }

    setTaxRateErrorIndex(null);
    setErrors("");
    setSearchedProducts((current) => {
      const next = new Map(current);
      next.set(product._id, product);
      return next;
    });
    setForm((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          productId: product._id,
          quantityOrdered: "1",
          unitCost: String(product.costPrice ?? 0),
          taxRate: ""
        }
      ]
    }));
    closeProductSearch();
    focusProductQuantity(product._id);
  };

  const updateLine = (index, field, value) => {
    setForm((prev) => {
      const nextItems = [...prev.items];
      const updated = { ...nextItems[index], [field]: value };

      if (field === "productId") {
        updated.taxRate = "";
        const selected = productMap.get(value);
        if (selected) {
          updated.unitCost = String(selected.costPrice ?? 0);
        }
      }

      nextItems[index] = updated;
      return { ...prev, items: nextItems };
    });
    if (field === "taxRate") setTaxRateErrorIndex(null);
    setErrors("");
  };

  const addLine = () => {
    const used = new Set(form.items.map((item) => item.productId));
    const nextProduct =
      availableProducts.find((product) => !used.has(product._id)) ||
      availableProducts[0];
    if (!nextProduct) return;

    setTaxRateErrorIndex(null);
    setErrors("");
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: nextProduct._id,
          quantityOrdered: "1",
          unitCost: String(nextProduct.costPrice ?? 0),
          taxRate: ""
        }
      ]
    }));
  };

  const removeLine = (index) => {
    setTaxRateErrorIndex(null);
    setErrors("");
    if (!isEditing && form.items.length === 1) {
      openProductSearch();
    }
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
    setTaxRateErrorIndex(null);
    if (!form.supplierId) {
      setErrors("Please select an active supplier.");
      return false;
    }
    if (form.items.length === 0) {
      setErrors("Add at least one product to the purchase order.");
      return false;
    }

    const seen = new Set();
    for (const [index, item] of form.items.entries()) {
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
      if (!isValidGstRate(item.taxRate)) {
        setTaxRateErrorIndex(index);
        setErrors(GST_RATE_VALIDATION_MESSAGE);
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

  const productOptions = availableProducts.map((product) => ({
    value: product._id,
    label: `${product.name} (${product.sku})`
  }));

  return (
    <div className="space-y-4">
      {errors && (
        <NoticeBanner tone="error" message={errors} />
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

      {!isEditing && (form.items.length === 0 || isProductSearchOpen) && (
        <div className="relative z-20 space-y-2">
          <Input
            ref={productSearchInputRef}
            id="poProductSearch"
            label="Find products to add"
            icon={Search}
            type="search"
            autoComplete="off"
            placeholder="Search by name, SKU, or barcode..."
            value={productSearch}
            onChange={handleProductSearchChange}
            rightElement={
              productSearch ? (
                <button
                  type="button"
                  onClick={resetProductSearch}
                  aria-label="Clear product search"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-content focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null
            }
          />

          <div
            className="min-h-5 text-xs text-content-muted"
            aria-live="polite"
          >
            {searchLoading ? (
              <span className="inline-flex items-center gap-1.5 text-primary-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Searching products...
              </span>
            ) : searchError ? (
              <span role="alert" className="text-danger-700">
                {searchError}
              </span>
            ) : searchNotice ? (
              <span>{searchNotice}</span>
            ) : !productSearch.trim() ? (
              <span>Search across product names, SKUs, and barcodes.</span>
            ) : searchResults.length === 0 ? (
              <span>No products match “{productSearch.trim()}”.</span>
            ) : null}
          </div>

          {searchResults.length > 0 && (
            <ul
              className="max-h-60 overflow-y-auto overscroll-contain rounded-card border border-outline bg-surface divide-y divide-neutral-100"
              aria-label="Product search results"
            >
              {searchResults.map((product) => {
                const alreadyAdded = form.items.some(
                  (item) => item.productId === product._id
                );
                return (
                  <li key={product._id}>
                    <button
                      type="button"
                      onClick={() => addSearchProduct(product)}
                      disabled={submitting}
                      aria-label={
                        alreadyAdded
                          ? `Focus existing ${product.name} purchase order line`
                          : `Add ${product.name} to purchase order`
                      }
                      className="flex w-full min-w-0 items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-primary-50/70 focus-visible:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-content">
                          {product.name}
                        </span>
                        <span className="mt-0.5 flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-content-muted">
                          <span className="max-w-full break-all">
                            SKU: {product.sku || "—"}
                          </span>
                          <span className="max-w-full break-all">
                            Barcode: {product.barcode || "—"}
                          </span>
                          <span>
                            Current stock: {product.totalStock ?? "—"}
                          </span>
                          <span>
                            Purchase price:{" "}
                            {formatCurrency(Number(product.costPrice) || 0)}
                          </span>
                        </span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                          alreadyAdded
                            ? "bg-success-50 text-success-700"
                            : "bg-primary-50 text-primary-700"
                        }`}
                      >
                        {alreadyAdded ? "In order" : "Add"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {form.items.length > 0 && (
        <>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-content">
                Order Items ({form.items.length})
              </span>
              {isEditing ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addLine}
                  disabled={availableProducts.length === 0}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Item
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={
                    isProductSearchOpen
                      ? closeProductSearch
                      : openProductSearch
                  }
                >
                  {isProductSearchOpen ? (
                    <X className="h-3.5 w-3.5" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {isProductSearchOpen
                    ? "Close Product Search"
                    : "Add Another Product"}
                </Button>
              )}
            </div>

            <div className="space-y-2.5">
              {form.items.map((line, index) => (
                <div
                  key={index}
                  className={`grid grid-cols-2 gap-2.5 rounded-card border p-3 transition-colors md:grid-cols-12 md:items-end ${
                    highlightedProductId === line.productId
                      ? "border-primary-400 bg-primary-50/70 ring-2 ring-primary-500/20"
                      : "border-outline bg-surface-muted/70"
                  }`}
                >
                  <div className="col-span-2 min-w-0 md:col-span-4">
                    <Select
                      label="Product"
                      value={line.productId}
                      onChange={(e) =>
                        updateLine(index, "productId", e.target.value)
                      }
                      options={productOptions}
                    />
                  </div>
                  <div className="col-span-1 min-w-0 md:col-span-2">
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      label="Qty"
                      value={line.quantityOrdered}
                      ref={(input) => {
                        if (input) {
                          quantityInputRefs.current.set(line.productId, input);
                        } else {
                          quantityInputRefs.current.delete(line.productId);
                        }
                      }}
                      onChange={(e) =>
                        updateLine(index, "quantityOrdered", e.target.value)
                      }
                    />
                  </div>
                  <div className="col-span-1 min-w-0 md:col-span-2">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      label="Unit Cost (₹)"
                      value={line.unitCost}
                      onChange={(e) =>
                        updateLine(index, "unitCost", e.target.value)
                      }
                    />
                  </div>
                  <div className="col-span-1 min-w-0 md:col-span-2">
                    <Input
                      id={`poLineGstRate-${index}`}
                      type="number"
                      min="0"
                      max="28"
                      step="1"
                      label="GST %"
                      placeholder="Enter GST (%)"
                      value={line.taxRate}
                      onChange={(e) =>
                        updateLine(index, "taxRate", e.target.value)
                      }
                      error={
                        taxRateErrorIndex === index
                          ? GST_RATE_VALIDATION_MESSAGE
                          : ""
                      }
                    />
                  </div>
                  <div className="col-span-1 flex items-center justify-end gap-2 self-end pb-1.5 md:col-span-2 md:pb-1">
                    <span className="text-xs font-bold text-content tabular-nums md:hidden">
                      {formatCurrency(computedLines[index]?.lineTotal || 0)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeLine(index)}
                      disabled={isEditing && form.items.length === 1}
                      className="sm-icon-btn h-8 w-8 hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700 disabled:opacity-40"
                      title="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-card border border-outline bg-surface-muted/70 p-4 text-sm tabular-nums">
            <div className="flex justify-between text-content-muted">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="mt-1.5 flex justify-between text-content-muted">
              <span>Tax Total</span>
              <span>{formatCurrency(taxAmount)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-outline pt-2 text-base font-bold text-content">
              <span>Grand Total</span>
              <span className="text-primary-700">{formatCurrency(totalAmount)}</span>
            </div>
          </div>
        </>
      )}

      <div className="space-y-1.5">
        <label htmlFor="poNotes" className="block text-xs font-medium text-neutral-700">
          Notes (Optional)
        </label>
        <textarea
          id="poNotes"
          rows={2}
          placeholder="Delivery instructions or supplier notes..."
          value={form.notes}
          onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
          className="sm-input min-h-18 py-2"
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
      maxWidth="max-w-[calc(100vw-1rem)] sm:max-w-4xl"
      dialogClassName="overflow-x-hidden max-sm:[&_input]:text-base! max-sm:[&_select]:text-base! max-sm:[&_textarea]:text-base!"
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
