import { useState } from "react";
import {
  ArrowRight,
  Minus,
  PauseCircle,
  Plus,
  ShoppingCart,
  LoaderCircle,
  Trash2,
  X,
} from "lucide-react";
import { formatCurrency } from "../../utils/formatCurrency";
import { Button } from "../common/Button";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { EmptyState } from "../common/EmptyState";
import { SafeProductImage } from "../products/SafeProductImage";

const CartItem = ({ item, pricing, onQuantityChange, onRemove, disabled }) => {
  const [quantityDraft, setQuantityDraft] = useState(null);
  const [quantityError, setQuantityError] = useState("");
  const quantityLimit = Math.floor(item.availableStock);
  const quantityText = quantityDraft ?? String(item.quantity);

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
    <li className="border-b border-neutral-100 py-3 transition-colors last:border-b-0">
      <div className="flex min-w-0 gap-3">
        <SafeProductImage
          src={item.imageUrl}
          alt=""
          className="h-12 w-12 shrink-0 rounded-control border border-outline bg-surface-muted object-contain p-0.5"
          fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700"
          iconClassName="h-5 w-5"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-semibold leading-snug text-content">
                {item.name}
              </h3>
              <p className="mt-0.5 text-xs font-medium text-neutral-600 tabular-nums">
                {formatCurrency(item.sellingPrice)} / {item.unit}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRemove(item.productId)}
              disabled={disabled}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control text-neutral-500 transition hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-600"
              aria-label={`Remove ${item.name} from cart`}
              title="Remove item"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-control border border-outline bg-surface shadow-xs">
              <button
                type="button"
                onClick={() => applyQuantity(item.quantity - 1)}
                disabled={disabled || item.quantity <= 1}
                className="inline-flex h-9 w-9 items-center justify-center rounded-l-control text-neutral-600 transition-colors hover:bg-neutral-100 disabled:opacity-40"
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
                className="h-9 w-12 border-x border-outline text-center text-sm font-semibold text-content tabular-nums focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500"
              />
              <button
                type="button"
                onClick={() => applyQuantity(item.quantity + 1)}
                disabled={disabled || item.quantity >= quantityLimit}
                className="inline-flex h-9 w-9 items-center justify-center rounded-r-control text-neutral-600 transition-colors hover:bg-neutral-100 disabled:opacity-40"
                aria-label={`Increase ${item.name} quantity`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-right text-sm font-semibold text-content tabular-nums">
              {formatCurrency(
                pricing?.lineTotal ?? item.sellingPrice * item.quantity,
              )}
            </p>
          </div>
          {quantityError && (
            <p className="mt-1 text-xs text-danger-700" role="alert">
              {quantityError}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-content-muted">
            <span className="break-all">SKU: {item.sku || "—"}</span>
            {item.barcode && (
              <span className="break-all">Barcode: {item.barcode}</span>
            )}
            <span>
              GST {item.gstRate}% · {quantityLimit} available
            </span>
          </div>
          {item.quantity > quantityLimit && (
            <p className="mt-1 text-xs text-danger-700" role="alert">
              Only {quantityLimit} available. Reduce or remove this item before
              checkout.
            </p>
          )}
          {!item.inventoryConsistent && (
            <p className="mt-1 text-xs text-danger-700" role="alert">
              Inventory records need review before checkout.
            </p>
          )}
          {pricing?.lineDiscount > 0 && (
            <p className="mt-2 flex items-center justify-between gap-3 text-xs text-success-700">
              <span>Allocated discount</span>
              <span>-{formatCurrency(pricing.lineDiscount)}</span>
            </p>
          )}
        </div>
      </div>
    </li>
  );
};

export const PosDiscountEditor = ({
  discount,
  onDiscountChange,
  disabled = false,
  error = "",
}) => (
  <fieldset
    disabled={disabled}
    className="rounded-card border border-outline bg-neutral-50/50 p-3 disabled:opacity-60"
  >
    <legend className="px-1 text-sm font-semibold text-content">
      Authorized sale discount
    </legend>
    <label
      htmlFor="posDiscountType"
      className="mb-1 block text-xs font-medium text-content-muted"
    >
      Discount type
    </label>
    <select
      id="posDiscountType"
      value={discount?.type || "none"}
      onChange={(event) => {
        const type = event.target.value;
        onDiscountChange(
          type === "none" ? null : { type, value: discount?.value || 0 },
        );
      }}
      className="h-10 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
    >
      <option value="none">No discount</option>
      <option value="percentage">Percentage</option>
      <option value="fixed">Fixed amount</option>
    </select>
    {discount && (
      <label className="mt-3 block text-xs font-medium text-content-muted">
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
              value: Number(event.target.value),
            })
          }
          className="mt-1 h-10 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
      </label>
    )}
    <p className="mt-2 text-[11px] leading-relaxed text-content-muted">
      The backend revalidates discount authorization and amount. Discounts are
      allocated across cart items before tax.
    </p>
    {error && (
      <p className="mt-2 text-xs text-danger-700" role="alert">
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
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const pricingByProductId = new Map(
    totals.items.map((item) => [item.productId, item]),
  );

  const confirmClearCart = () => {
    onClear();
    setConfirmClear(false);
  };

  return (
    <>
      <section className="flex min-h-full flex-col rounded-card border border-outline bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-3 py-2.5 sm:px-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-content">
              <ShoppingCart className="h-4 w-4 text-primary-700" />
              Cart
              <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs text-primary-700">
                {itemCount}
              </span>
            </h2>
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
                <PauseCircle className="h-3.5 w-3.5" />
                Hold Bill
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              disabled={items.length === 0 || checkingOut || holdingBill}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
          <div className="min-w-0 px-3 sm:px-4">
            {items.length === 0 ? (
              <div className="flex min-h-[14rem] items-center justify-center">
                <EmptyState
                  title="Your cart is empty"
                  description="Add a product from the search results or scan its barcode."
                />
              </div>
            ) : (
              <ul
                aria-label="Cart items"
                className="grid grid-cols-1 gap-x-6 2xl:grid-cols-2"
              >
                {items.map((item) => (
                  <CartItem
                    key={item.productId}
                    item={item}
                    pricing={pricingByProductId.get(item.productId)}
                    onQuantityChange={onQuantityChange}
                    onRemove={onRemove}
                    disabled={checkingOut}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-neutral-100 px-3 py-3 sm:px-4 lg:sticky lg:top-3 lg:self-start lg:border-l lg:border-t-0">
            <div className="space-y-2 rounded-card border border-outline bg-neutral-50/60 p-3 text-sm sm:p-3.5">
            <div className="flex justify-between text-neutral-600">
              <span>Total item quantity</span>
              <span className="font-medium tabular-nums">{totals.totalQuantity}</span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span className="font-medium tabular-nums">{formatCurrency(totals.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-success-700">
              <span>
                Discount
                {discount?.type === "percentage"
                  ? ` (${discount.value}%)`
                  : ""}
                {discount?.type === "fixed" ? " (fixed)" : ""}
              </span>
              <span className="ml-auto flex items-center gap-3">
                {canApplyDiscount && (
                  <button
                    type="button"
                    onClick={onOpenDiscount}
                    disabled={items.length === 0 || checkingOut || holdingBill}
                    className="rounded px-1 py-0.5 text-xs font-semibold text-primary-700 underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                  >
                    {discount ? "Edit" : "Apply"}
                  </button>
                )}
                <span className="font-medium tabular-nums">
                  {totals.totalDiscount > 0
                    ? `-${formatCurrency(totals.totalDiscount)}`
                    : formatCurrency(0)}
                </span>
              </span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>Taxable amount</span>
              <span>{formatCurrency(totals.taxableAmount)}</span>
            </div>
            <div className="space-y-1.5 border-t border-neutral-100 pt-2">
              {totals.taxBreakdown.map((tax) => (
                <div
                  key={tax.taxRate}
                  className="rounded-control bg-neutral-50 p-2 text-xs text-neutral-600"
                >
                  <div className="flex justify-between gap-2 font-medium">
                    <span>
                      GST {tax.taxRate}% on {formatCurrency(tax.taxableAmount)}
                    </span>
                    <span>{formatCurrency(tax.totalTax)}</span>
                  </div>
                  {tax.cgstAmount !== null && tax.cgstAmount !== undefined && (
                    <div className="mt-1 flex justify-between">
                      <span>CGST</span>
                      <span>{formatCurrency(tax.cgstAmount)}</span>
                    </div>
                  )}
                  {tax.sgstAmount !== null && tax.sgstAmount !== undefined && (
                    <div className="flex justify-between">
                      <span>SGST</span>
                      <span>{formatCurrency(tax.sgstAmount)}</span>
                    </div>
                  )}
                  {tax.igstAmount !== null && tax.igstAmount !== undefined && (
                    <div className="mt-1 flex justify-between">
                      <span>IGST</span>
                      <span>{formatCurrency(tax.igstAmount)}</span>
                    </div>
                  )}
                  {tax.taxType === "unconfigured" && (
                    <p className="mt-1 text-warning-700">
                      Tax split is unavailable until store jurisdiction is
                      configured.
                    </p>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>GST / Tax</span>
              <span className="font-medium tabular-nums">
                {formatCurrency(totals.taxTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-control border border-primary-100 bg-primary-50 px-3 py-3 text-content">
              <span className="text-sm font-semibold">Payable Amount</span>
              <span className="text-lg font-bold text-primary-700 tabular-nums sm:text-xl">
                {formatCurrency(totals.total)}
              </span>
            </div>
          </div>
          <Button
            className="mt-3 w-full"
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
          <p className="mt-2 text-center text-xs text-neutral-500">
            Review customer details, GST breakdown, and confirm the sale at
            checkout.
            </p>
          </div>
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
