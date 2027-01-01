import { memo, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Barcode,
  LoaderCircle,
  Minus,
  PauseCircle,
  Percent,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { formatCurrency } from "../../utils/formatCurrency";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { SafeProductImage } from "../products/SafeProductImage";

const CartItem = memo(
  ({
    item,
    pricing,
    onQuantityChange,
    onRemove,
    disabled,
    reducedMotion,
  }) => {
    const [quantityDraft, setQuantityDraft] = useState(null);
    const [quantityError, setQuantityError] = useState("");
    const quantityLimit = Math.floor(item.availableStock);
    const quantityText = quantityDraft ?? String(item.quantity);
    const hasStockWarning =
      item.quantity > quantityLimit || !item.inventoryConsistent;

    const applyQuantity = (value) => {
      const result = onQuantityChange(item.productId, value);
      setQuantityError(result.ok ? "" : result.message);
    };

    const handleQuantityInput = (event) => {
      const value = event.target.value;
      setQuantityDraft(value);

      if (!/^\d+$/.test(value)) {
        setQuantityError("Enter a positive whole number.");
        return;
      }
      applyQuantity(Number(value));
    };

    const resetQuantityInput = () => {
      setQuantityDraft(null);
      setQuantityError("");
    };

    return (
    <motion.li
      initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0, x: -12, scale: 0.98 }}
      transition={{ duration: reducedMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      className={`group rounded-card border p-3 shadow-[0_1px_2px_rgb(15_23_42_/_0.03)] transition-[border-color,background-color,box-shadow] duration-150 sm:p-3.5 ${
        hasStockWarning
          ? "border-danger-200 bg-danger-50/35"
          : "border-outline/90 bg-surface hover:border-primary-200 hover:shadow-[0_4px_14px_-4px_rgb(79_70_229_/_0.09)]"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <SafeProductImage
          src={item.imageUrl}
          alt=""
          className="h-12 w-12 shrink-0 rounded-control border border-outline bg-surface-muted object-contain p-1 sm:h-13 sm:w-13"
          fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-control border border-primary-100 bg-primary-50 text-primary-700 sm:h-13 sm:w-13"
          iconClassName="h-5 w-5"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-semibold leading-snug text-content">
                {item.name}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-content-muted">
                <span className="font-medium text-neutral-700 tabular-nums">
                  {formatCurrency(item.sellingPrice)} / {item.unit}
                </span>
                <span aria-hidden="true" className="text-neutral-300">
                  ·
                </span>
                <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-neutral-600 tabular-nums">
                  GST {item.gstRate}%
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums ${
                    quantityLimit <= 5
                      ? "bg-warning-50 text-warning-700"
                      : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {quantityLimit} in stock
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onRemove(item.productId)}
              disabled={disabled}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-neutral-400 transition-colors hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-600 disabled:opacity-40"
              aria-label={`Remove ${item.name} from cart`}
              title="Remove item"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-control border border-outline bg-surface shadow-xs">
              <button
                type="button"
                onClick={() => applyQuantity(item.quantity - 1)}
                disabled={disabled || item.quantity <= 1}
                className="inline-flex h-9 w-9 items-center justify-center rounded-l-control text-neutral-600 transition-colors hover:bg-primary-50 hover:text-primary-700 disabled:opacity-35"
                aria-label={`Decrease ${item.name} quantity`}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={`${item.name} quantity`}
                value={quantityText}
                onChange={handleQuantityInput}
                onBlur={resetQuantityInput}
                disabled={disabled}
                className="h-9 w-12 border-x border-outline bg-surface text-center text-sm font-bold text-content tabular-nums focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500"
              />
              <button
                type="button"
                onClick={() => applyQuantity(item.quantity + 1)}
                disabled={disabled || item.quantity >= quantityLimit}
                className="inline-flex h-9 w-9 items-center justify-center rounded-r-control text-neutral-600 transition-colors hover:bg-primary-50 hover:text-primary-700 disabled:opacity-35"
                aria-label={`Increase ${item.name} quantity`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="ml-auto text-right">
              <p className="text-base font-bold tracking-tight text-content tabular-nums">
                {formatCurrency(
                  pricing?.lineTotal ?? item.sellingPrice * item.quantity,
                )}
              </p>
              {pricing?.lineDiscount > 0 ? (
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-success-700 tabular-nums">
                  <Tag className="h-3 w-3" />
                  Discount -{formatCurrency(pricing.lineDiscount)}
                </p>
              ) : (
                pricing?.taxTotal > 0 && (
                  <p className="mt-0.5 text-[11px] text-content-muted tabular-nums">
                    incl. {formatCurrency(pricing.taxTotal)} tax
                  </p>
                )
              )}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-neutral-100/80 pt-2 text-[11px] text-content-muted">
            <span className="break-all font-mono">SKU: {item.sku || "—"}</span>
            {item.barcode && (
              <span className="inline-flex items-center gap-1 break-all font-mono">
                <Barcode className="h-3 w-3 shrink-0 text-neutral-400" />
                {item.barcode}
              </span>
            )}
          </div>

          {quantityError && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger-700" role="alert">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {quantityError}
            </p>
          )}
          {item.quantity > quantityLimit && (
            <p
              className="mt-1.5 flex items-center gap-1.5 rounded-control border border-danger-200 bg-danger-50 px-2.5 py-1.5 text-xs font-medium text-danger-700"
              role="alert"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Only {quantityLimit} available. Reduce or remove this item before checkout.
            </p>
          )}
          {!item.inventoryConsistent && (
            <p
              className="mt-1.5 flex items-center gap-1.5 rounded-control border border-danger-200 bg-danger-50 px-2.5 py-1.5 text-xs font-medium text-danger-700"
              role="alert"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Inventory records need review before checkout.
            </p>
          )}
        </div>
      </div>
    </motion.li>
    );
  },
  (previous, next) =>
    previous.item === next.item &&
    previous.pricing?.lineTotal === next.pricing?.lineTotal &&
    previous.pricing?.lineDiscount === next.pricing?.lineDiscount &&
    previous.pricing?.taxTotal === next.pricing?.taxTotal &&
    previous.onQuantityChange === next.onQuantityChange &&
    previous.onRemove === next.onRemove &&
    previous.disabled === next.disabled &&
    previous.reducedMotion === next.reducedMotion,
);

export const PosDiscountEditor = ({
  discount,
  onDiscountChange,
  disabled = false,
  error = "",
}) => (
  <fieldset
    disabled={disabled}
    className="rounded-card border border-outline bg-surface-muted/70 p-3.5 disabled:opacity-60"
  >
    <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold text-content">
      <Percent className="h-3.5 w-3.5 text-primary-700" />
      Authorized sale discount
    </legend>
    <label
      htmlFor="posDiscountType"
      className="mb-1.5 block text-xs font-medium text-neutral-700"
    >
      Discount type
    </label>
    <select
      id="posDiscountType"
      value={discount?.type || "none"}
      onChange={(event) => {
        const type = event.target.value;
        onDiscountChange(
          type === "none" ? null : { type, value: discount?.value ?? "" },
        );
      }}
      className="sm-input"
    >
      <option value="none">No discount</option>
      <option value="percentage">Percentage (%)</option>
      <option value="fixed">Fixed amount (₹)</option>
    </select>
    {discount && (
      <label className="mt-3 block text-xs font-medium text-neutral-700">
        {discount.type === "percentage"
          ? "Discount percentage"
          : "Discount amount (₹)"}
        <input
          type="number"
          min="0.01"
          step="0.01"
          max={discount.type === "percentage" ? 100 : undefined}
          value={discount.value ?? ""}
          onChange={(event) =>
            onDiscountChange({
              ...discount,
              value:
                event.target.value === "" ? "" : Number(event.target.value),
            })
          }
          className="sm-input mt-1.5 tabular-nums"
        />
      </label>
    )}
    <p className="mt-2.5 text-[11px] leading-relaxed text-content-muted">
      The backend revalidates discount authorization and amount. Discounts are
      allocated across cart items before tax.
    </p>
    {error && (
      <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger-700" role="alert">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        {error}
      </p>
    )}
  </fieldset>
);

export const PosCartPanel = ({
  items,
  totals,
  onQuantityChange,
  onRemove,
  onClear,
  onHold,
  onCheckout,
  checkingOut = false,
  holdingBill = false,
  holdDisabled = false,
  discount = null,
  canApplyDiscount = false,
  onOpenDiscount,
  checkoutDisabled = false,
  onFindProducts,
}) => {
  const reducedMotion = useReducedMotion();
  const [confirmClear, setConfirmClear] = useState(false);
  const itemCount = useMemo(
    () => items.reduce((total, item) => total + item.quantity, 0),
    [items],
  );
  const pricingByProductId = useMemo(
    () => new Map(totals.items.map((item) => [item.productId, item])),
    [totals.items],
  );

  const confirmClearCart = () => {
    onClear();
    setConfirmClear(false);
  };

  return (
    <>
      <section className="flex h-full min-h-[26rem] flex-col overflow-hidden rounded-card border border-outline bg-surface shadow-card">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-outline bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-50 to-primary-200/80 text-primary-700 ring-1 ring-inset ring-primary-200/70">
              <ShoppingCart className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight text-content sm:text-base">
                Current Bill
                <Badge tone={itemCount > 0 ? "info" : "neutral"} className="min-h-5 px-2 text-[11px]">
                  {itemCount} {itemCount === 1 ? "unit" : "units"}
                </Badge>
              </h2>
              <p className="text-[11px] text-content-muted tabular-nums">
                {items.length} {items.length === 1 ? "line item" : "line items"} in active cart
              </p>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            {onHold && (
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                disabled={
                  items.length === 0 ||
                  checkingOut ||
                  holdingBill ||
                  holdDisabled
                }
                onClick={onHold}
              >
                <PauseCircle className="h-3.5 w-3.5 text-primary-700" />
                Hold Bill
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700 sm:w-auto"
              disabled={items.length === 0 || checkingOut || holdingBill}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] xl:grid-cols-[minmax(0,1fr)_minmax(350px,410px)]">
          {/* Left: Cart Items Ledger */}
          <div className="flex min-h-0 min-w-0 flex-col bg-surface-muted/40">
            {items.length === 0 ? (
              <div className="flex min-h-[18rem] flex-1 flex-col items-center justify-center p-6 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
                  <ShoppingCart className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-bold tracking-tight text-content">
                  Your cart is empty
                </h3>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-content-muted sm:text-sm">
                  Scan a product barcode with your scanner or camera, or browse the catalog to start billing.
                </p>
                {onFindProducts && (
                  <Button
                    size="md"
                    onClick={onFindProducts}
                    className="mt-5"
                  >
                    <Search className="h-4 w-4" />
                    Browse Products
                  </Button>
                )}
              </div>
            ) : (
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
                <ul
                  aria-label="Cart items"
                  className="space-y-2.5"
                >
                  <AnimatePresence initial={false}>
                    {items.map((item) => (
                      <CartItem
                        key={item.productId}
                        item={item}
                        pricing={pricingByProductId.get(item.productId)}
                        onQuantityChange={onQuantityChange}
                        onRemove={onRemove}
                        disabled={checkingOut}
                        reducedMotion={reducedMotion}
                      />
                    ))}
                  </AnimatePresence>
                </ul>
              </div>
            )}
          </div>

          {/* Right: Summary & Checkout Panel */}
          <aside
            aria-label="Bill summary"
            className="no-scrollbar flex flex-col border-t border-outline bg-surface p-3.5 sm:p-4 lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l"
          >
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-content">
                <Receipt className="h-4 w-4 text-primary-700" aria-hidden="true" />
                Order Summary
              </h3>
              <span className="text-xs font-medium text-content-muted tabular-nums">
                Qty: {totals.totalQuantity}
              </span>
            </div>

            <div className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-neutral-600">
                <span>Total item quantity</span>
                <span className="font-semibold text-content tabular-nums">
                  {totals.totalQuantity}
                </span>
              </div>

              <div className="flex items-center justify-between text-neutral-600">
                <span>Subtotal</span>
                <span className="font-semibold text-content tabular-nums">
                  {formatCurrency(totals.subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-control border border-outline bg-surface-muted/70 px-3 py-2 text-success-700">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                  <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Discount
                    {discount?.type === "percentage"
                      ? ` (${discount.value}%)`
                      : ""}
                    {discount?.type === "fixed" ? " (fixed)" : ""}
                  </span>
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-2.5">
                  {canApplyDiscount && (
                    <button
                      type="button"
                      onClick={onOpenDiscount}
                      disabled={items.length === 0 || checkingOut || holdingBill}
                      className="rounded-md bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700 ring-1 ring-inset ring-primary-200 transition-colors hover:bg-primary-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                      {discount ? "Edit" : "Apply"}
                    </button>
                  )}
                  <span className="font-semibold tabular-nums">
                    {totals.totalDiscount > 0
                      ? `-${formatCurrency(totals.totalDiscount)}`
                      : formatCurrency(0)}
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between text-neutral-600">
                <span>Taxable amount</span>
                <span className="font-medium text-content tabular-nums">
                  {formatCurrency(totals.taxableAmount)}
                </span>
              </div>

              {totals.taxBreakdown.length > 0 && (
                <div className="space-y-1.5 border-t border-neutral-100 pt-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                    GST Breakdown
                  </p>
                  {totals.taxBreakdown.map((tax) => (
                    <div
                      key={tax.taxRate}
                      className="rounded-control border border-outline/80 bg-surface-muted/60 px-2.5 py-2 text-xs text-neutral-600"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-neutral-700">
                        <span className="tabular-nums">
                          GST {tax.taxRate}% on {formatCurrency(tax.taxableAmount)}
                        </span>
                        <span className="tabular-nums">
                          {formatCurrency(tax.totalTax)}
                        </span>
                      </div>
                      {tax.cgstAmount !== null && tax.cgstAmount !== undefined && (
                        <div className="mt-1 flex justify-between text-[11px] text-content-muted tabular-nums">
                          <span>CGST</span>
                          <span>{formatCurrency(tax.cgstAmount)}</span>
                        </div>
                      )}
                      {tax.sgstAmount !== null && tax.sgstAmount !== undefined && (
                        <div className="flex justify-between text-[11px] text-content-muted tabular-nums">
                          <span>SGST</span>
                          <span>{formatCurrency(tax.sgstAmount)}</span>
                        </div>
                      )}
                      {tax.igstAmount !== null && tax.igstAmount !== undefined && (
                        <div className="mt-1 flex justify-between text-[11px] text-content-muted tabular-nums">
                          <span>IGST</span>
                          <span>{formatCurrency(tax.igstAmount)}</span>
                        </div>
                      )}
                      {tax.taxType === "unconfigured" && (
                        <p className="mt-1 text-[11px] text-warning-700">
                          Tax split is unavailable until store jurisdiction is configured.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-neutral-100 pt-2.5 text-neutral-600">
                <span>GST / Tax</span>
                <span className="font-semibold text-content tabular-nums">
                  {formatCurrency(totals.taxTotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-card border border-primary-200/90 bg-gradient-to-br from-primary-50 via-indigo-50/70 to-surface px-3.5 py-3 text-content shadow-xs sm:gap-3 sm:px-4 sm:py-3.5">
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-primary-700">
                    Payable Amount
                  </span>
                  <span className="text-[11px] text-primary-700/80">
                    Inclusive of GST
                  </span>
                </div>
                <motion.span
                  key={totals.total}
                  initial={reducedMotion ? false : { opacity: 0.55, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                  className="shrink-0 text-xl font-bold tracking-[-0.02em] text-primary-800 tabular-nums sm:text-2xl"
                >
                  {formatCurrency(totals.total)}
                </motion.span>
              </div>
            </div>

            <div className="mt-auto pt-4 lg:sticky lg:bottom-0 lg:z-10 lg:-mx-4 lg:border-t lg:border-neutral-100 lg:bg-surface lg:px-4 lg:pt-3 lg:pb-1">
              <Button
                className="h-12 w-full text-sm font-semibold shadow-sm shadow-primary-600/20 sm:text-base"
                size="lg"
                disabled={
                  items.length === 0 ||
                  checkingOut ||
                  holdingBill ||
                  checkoutDisabled ||
                  Boolean(totals.discountError)
                }
                onClick={onCheckout}
              >
                {checkingOut && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {checkingOut ? "Processing checkout…" : "Proceed to Checkout"}
                {!checkingOut && <ArrowRight className="h-4 w-4" />}
              </Button>
              <p className="mt-2 text-center text-[11px] leading-relaxed text-content-muted">
                Review customer details, GST breakdown, and confirm the sale at checkout.
              </p>
            </div>
          </aside>
        </div>
      </section>

      <ConfirmDialog
        isOpen={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={confirmClearCart}
        title="Clear the cart?"
        message="This will remove all products currently in the cart."
        confirmLabel="Clear cart"
      />
    </>
  );
};
