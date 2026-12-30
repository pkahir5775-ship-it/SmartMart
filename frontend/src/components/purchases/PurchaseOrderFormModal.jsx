import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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

const PurchaseOrderProductSearchPanel = ({
  disabled,
  isOpen,
  shouldFocus,
  existingProductIds,
  onAddProduct,
  onFocusProduct
}) => {
  const reducedMotion = useReducedMotion();
  const [productSearch, setProductSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchNotice, setSearchNotice] = useState("");
  const searchRequestRef = useRef(null);
  const productSearchInputRef = useRef(null);
  const debouncedSearch = useDebounce(productSearch, 300).trim();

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
    if (shouldFocus) productSearchInputRef.current?.focus({ preventScroll: true });
  }, [shouldFocus]);

  useEffect(() => {
    if (isOpen) return;
    searchRequestRef.current?.abort();
    searchRequestRef.current = null;
  }, [isOpen]);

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

  const addSearchProduct = (product) => {
    if (!product?._id) {
      setSearchError("Unable to add this product. Please try again.");
      return;
    }

    if (existingProductIds.has(product._id)) {
      setSearchNotice(
        `${product.name} is already in this purchase order. Update its quantity on the highlighted line.`
      );
      onFocusProduct(product._id);
      return;
    }

    onAddProduct(product);
  };

  return (
    <>
      <div className="mb-3 flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 ring-1 ring-primary-200/70">
          <Search className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 pt-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-sm font-semibold tracking-tight text-content">
              Add products to your order
            </h3>
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-700 ring-1 ring-primary-100">
              Product search
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-content-muted">
            Find items by product name, SKU, or barcode.
          </p>
        </div>
      </div>

      <div className="relative z-30">
        <Input
          ref={productSearchInputRef}
          id="poProductSearch"
          label="Search products"
          icon={Search}
          type="search"
          autoComplete="off"
          placeholder="Search by name, SKU, or barcode..."
          value={productSearch}
          onChange={handleProductSearchChange}
          disabled={disabled}
          className="h-12! rounded-xl border-neutral-200 bg-white text-sm shadow-sm transition-shadow duration-200 focus:shadow-md motion-reduce:transition-none"
          rightElement={
            productSearch ? (
              <button
                type="button"
                onClick={resetProductSearch}
                disabled={disabled}
                aria-label="Clear product search"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors duration-150 hover:bg-neutral-100 hover:text-content focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 motion-reduce:transition-none"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null
          }
        />

        <div
          className="min-h-6 pt-1.5 text-xs text-content-muted"
          aria-live="polite"
        >
          {searchLoading ? (
            <span className="inline-flex items-center gap-1.5 text-primary-700">
              <Loader2
                className={
                  reducedMotion
                    ? "h-3.5 w-3.5"
                    : "h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                }
              />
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

        <AnimatePresence initial={false}>
          {searchResults.length > 0 && (
            <motion.ul
              key="product-search-results"
              initial={reducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -3 }}
              transition={{ duration: reducedMotion ? 0 : 0.14, ease: "easeOut" }}
              className="absolute inset-x-0 top-full z-30 mt-1 max-h-[min(16rem,40dvh)] divide-y divide-neutral-100 overflow-y-auto overscroll-contain rounded-xl border border-neutral-200 bg-white shadow-lg shadow-neutral-900/5"
              aria-label="Product search results"
            >
              <AnimatePresence initial={false}>
                {searchResults.map((product, index) => {
                  const alreadyAdded = existingProductIds.has(product._id);
                  return (
                    <motion.li
                      key={product._id}
                      initial={reducedMotion ? false : { opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reducedMotion ? undefined : { opacity: 0, y: -2 }}
                      transition={{
                        duration: reducedMotion ? 0 : 0.12,
                        delay: reducedMotion ? 0 : Math.min(index * 0.015, 0.06)
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => addSearchProduct(product)}
                        disabled={disabled}
                        aria-label={
                          alreadyAdded
                            ? `Focus existing ${product.name} purchase order line`
                            : `Add ${product.name} to purchase order`
                        }
                        className="flex w-full min-w-0 items-center justify-between gap-3 px-3 py-3 text-left transition-colors duration-150 hover:bg-primary-50/70 focus-visible:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 active:bg-primary-100/70 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none sm:px-4"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-content">
                              {product.name}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                alreadyAdded
                                  ? "bg-success-50 text-success-700"
                                  : "bg-primary-50 text-primary-700"
                              }`}
                            >
                              {alreadyAdded ? "In order" : "Add"}
                            </span>
                          </span>
                          <span className="mt-1.5 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[11px] text-content-muted">
                            <span className="max-w-full break-all">
                              SKU: {product.sku || "—"}
                            </span>
                            <span className="max-w-full break-all">
                              Barcode: {product.barcode || "—"}
                            </span>
                          </span>
                          <span className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <span className="text-content-muted">
                              Current stock: {product.totalStock ?? "—"}
                            </span>
                            <span className="font-semibold tabular-nums text-content">
                              Purchase price:{" "}
                              {formatCurrency(Number(product.costPrice) || 0)}
                            </span>
                          </span>
                        </span>
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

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
  submitting,
  submissionUncertain
}) => {
  const isEditing = Boolean(initialPo);
  const reducedMotion = useReducedMotion();
  const [form, setForm] = useState(() =>
    getInitialState(initialPo, suppliers)
  );
  const [errors, setErrors] = useState("");
  const [taxRateErrorIndex, setTaxRateErrorIndex] = useState(null);
  const [isProductSearchOpen, setIsProductSearchOpen] = useState(!initialPo);
  const [productSearchSession, setProductSearchSession] = useState(0);
  const [searchedProducts, setSearchedProducts] = useState(() => new Map());
  const [focusTarget, setFocusTarget] = useState(null);
  const [highlightedProductId, setHighlightedProductId] = useState(null);
  const quantityInputRefs = useRef(new Map());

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
    if (!focusTarget) return undefined;

    const input = quantityInputRefs.current.get(focusTarget.productId);
    if (!input) return undefined;

    input.scrollIntoView?.({
      block: "nearest",
      behavior: reducedMotion ? "auto" : "smooth"
    });
    input.focus({ preventScroll: true });
    setHighlightedProductId(focusTarget.productId);
    const timer = window.setTimeout(() => {
      setHighlightedProductId((current) =>
        current === focusTarget.productId ? null : current
      );
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [focusTarget, reducedMotion]);

  const openProductSearch = () => {
    setProductSearchSession((current) => current + 1);
    setIsProductSearchOpen(true);
  };

  const closeProductSearch = () => {
    setIsProductSearchOpen(false);
  };

  const focusProductQuantity = (productId) => {
    setFocusTarget({ productId });
  };

  const existingProductIds = useMemo(
    () => new Set(form.items.map((item) => item.productId)),
    [form.items]
  );

  const addSearchProduct = (product) => {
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
    setIsProductSearchOpen(false);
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
        setErrors("");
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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="no-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pb-1">
        {errors && (
          <NoticeBanner tone="error" message={errors} />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="poSupplier"
            label="Supplier *"
            placeholder="Select supplier"
            value={form.supplierId}
            disabled={submissionUncertain}
            onChange={(e) => setForm((p) => ({ ...p, supplierId: e.target.value }))}
            options={supplierOptions}
          />
          <Input
            id="poExpectedDate"
            type="date"
            label="Expected Delivery Date"
            value={form.expectedDeliveryDate}
            disabled={submissionUncertain}
            onChange={(e) =>
              setForm((p) => ({ ...p, expectedDeliveryDate: e.target.value }))
            }
          />
        </div>

        <AnimatePresence initial={false} mode="popLayout">
          {!isEditing && (form.items.length === 0 || isProductSearchOpen) && (
            <motion.section
              key="product-search-panel"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
              transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
              className="relative z-20 min-w-0 overflow-visible rounded-2xl border border-primary-100 bg-gradient-to-br from-primary-50/75 via-surface to-surface p-3.5 shadow-sm sm:p-4"
            >
              <PurchaseOrderProductSearchPanel
                key={productSearchSession}
                disabled={
                  submitting || submissionUncertain || !isProductSearchOpen
                }
                isOpen={isProductSearchOpen}
                shouldFocus={form.items.length > 0 && isProductSearchOpen}
                existingProductIds={existingProductIds}
                onAddProduct={addSearchProduct}
                onFocusProduct={focusProductQuantity}
              />
            </motion.section>
          )}
        </AnimatePresence>

        {form.items.length > 0 && (
          <section className="space-y-4">
            <div className="space-y-2.5">
              <div className="flex flex-col gap-3 rounded-2xl border border-outline bg-surface p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold tracking-tight text-content">
                    Order Items ({form.items.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-content-muted">
                    Review quantities, purchase prices, and GST.
                  </p>
                </div>
                {isEditing ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={addLine}
                    disabled={
                      submissionUncertain || availableProducts.length === 0
                    }
                    className="min-h-11 w-full shrink-0 motion-reduce:transition-none sm:min-h-10 sm:w-auto"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={
                      isProductSearchOpen
                        ? closeProductSearch
                        : openProductSearch
                    }
                    disabled={submissionUncertain}
                    className="min-h-11 w-full shrink-0 motion-reduce:transition-none sm:min-h-10 sm:w-auto"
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
                    key={line.productId}
                    className={`grid grid-cols-2 items-start gap-2.5 rounded-card border p-3 transition-colors md:grid-cols-12 ${
                      highlightedProductId === line.productId
                        ? "border-primary-400 bg-primary-50/70 ring-2 ring-primary-500/20"
                        : "border-outline bg-surface-muted/70"
                    }`}
                  >
                    <div className="col-span-2 min-w-0 md:col-span-4">
                      <Select
                        label="Product"
                        value={line.productId}
                        disabled={submissionUncertain}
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
                        disabled={submissionUncertain}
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
                        disabled={submissionUncertain}
                        onChange={(e) =>
                          updateLine(index, "unitCost", e.target.value)
                        }
                      />
                    </div>
                    <div className="col-span-1 min-w-0 md:col-span-3">
                      <Input
                        id={`poLineGstRate-${index}`}
                        type="number"
                        min="0"
                        max="28"
                        step="1"
                        label="GST %"
                        placeholder="Enter GST (%)"
                        value={line.taxRate}
                        disabled={submissionUncertain}
                        reserveErrorSpace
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
                    <div className="col-span-1 mt-5.5 flex h-control items-center justify-end gap-2 md:col-span-1">
                      <span className="text-xs font-bold text-content tabular-nums md:hidden">
                        {formatCurrency(computedLines[index]?.lineTotal || 0)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLine(index)}
                        disabled={
                          submissionUncertain ||
                          (isEditing && form.items.length === 1)
                        }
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
                <span className="text-primary-700">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
            </div>
          </section>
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
            disabled={submissionUncertain}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            className="sm-input min-h-18 py-2"
          />
        </div>

      </div>

      <div className="flex shrink-0 flex-col-reverse gap-2 pt-3 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          onClick={onClose}
          disabled={submitting || submissionUncertain}
        >
          Cancel
        </Button>
        {submissionUncertain ? (
          <Button
            variant="secondary"
            onClick={() => handleSave("draft")}
            disabled={submitting}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Check / Retry Purchase Order
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              onClick={() => handleSave("draft")}
              disabled={submitting}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? isEditing
                  ? "Saving..."
                  : "Saving Draft..."
                : isEditing
                  ? "Save Draft"
                  : "Save as Draft"}
            </Button>
            {!isEditing && (
              <Button
                onClick={() => handleSave("approved")}
                disabled={submitting}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Creating Purchase Order..." : "Create & Approve"}
              </Button>
            )}
          </>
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
  submitting = false,
  submissionUncertain = false
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting || submissionUncertain ? () => {} : onClose}
      title={initialPo ? `Edit Draft ${initialPo.poNumber}` : "Create Purchase Order"}
      maxWidth="max-w-[calc(100vw-1rem)] sm:max-w-4xl"
      scrollable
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
          submissionUncertain={submissionUncertain}
        />
      )}
    </Modal>
  );
};
