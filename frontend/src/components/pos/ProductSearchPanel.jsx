import { useState } from "react";
import {
  ArrowRight,
  Barcode,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  RotateCw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { formatCurrency } from "../../utils/formatCurrency";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { Input } from "../common/Input";
import { Pagination } from "../common/Pagination";
import { Select } from "../common/Select";
import { SafeProductImage } from "../products/SafeProductImage";

const formatStock = (stock) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(
    Number(stock) || 0
  );

const ProductSkeletonCard = () => (
  <div
    aria-hidden="true"
    className="flex h-56 min-w-0 flex-col justify-between rounded-card border border-outline bg-surface p-3.5 shadow-card sm:p-4"
  >
    <div className="flex h-[5.25rem] items-start gap-3">
      <div className="sm-shimmer h-13 w-13 shrink-0 rounded-control" />
      <div className="flex-1 space-y-2">
        <div className="sm-shimmer h-4 w-4/5 rounded-md" />
        <div className="sm-shimmer h-3 w-3/5 rounded-md" />
        <div className="sm-shimmer h-3 w-1/2 rounded-md" />
      </div>
    </div>
    <div className="space-y-2.5 pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="sm-shimmer h-5 w-24 rounded-md" />
        <div className="sm-shimmer h-4 w-16 rounded-full" />
      </div>
      <div className="sm-shimmer h-3 w-32 rounded-md" />
      <div className="sm-shimmer h-9 w-full rounded-control" />
    </div>
  </div>
);

const ProductCard = ({ product, cartQuantity, onAdd, disabled, reducedMotion }) => {
  const availableStock = product.availableStock ?? product.totalStock;
  const numericStock = Math.floor(Number(availableStock) || 0);
  const outOfStock = numericStock < 1;
  const lowStock = !outOfStock && numericStock <= 5;

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.14, ease: "easeOut" }}
      className={`group flex min-h-[12.25rem] min-w-0 flex-col overflow-hidden rounded-card border bg-surface p-3 shadow-card transition-[border-color,background-color,box-shadow,transform] duration-150 sm:min-h-56 sm:p-4 ${
        outOfStock
          ? "border-outline/80 bg-neutral-50/50 opacity-85"
          : cartQuantity > 0
            ? "border-primary-200 bg-primary-50/15 hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-[var(--shadow-card-hover)]"
            : "border-outline hover:-translate-y-0.5 hover:border-primary-200 hover:bg-primary-50/15 hover:shadow-[var(--shadow-card-hover)]"
      } active:translate-y-0 active:scale-[0.99] motion-reduce:transform-none`}
    >
      <div className="flex h-[5.25rem] min-w-0 items-start gap-3">
        <div className="relative shrink-0">
          <SafeProductImage
            src={product.imageUrl}
            alt=""
            className="h-13 w-13 shrink-0 rounded-control border border-outline bg-surface-muted p-1 object-contain"
            fallbackClassName="flex h-13 w-13 shrink-0 items-center justify-center rounded-control border border-outline bg-neutral-100 text-neutral-400"
            iconClassName="h-6 w-6"
          />
          {cartQuantity > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white shadow-xs ring-2 ring-surface tabular-nums"
            >
              {cartQuantity}
            </span>
          )}
        </div>
        <div className="h-full min-w-0 flex-1 overflow-hidden">
          <h3 className="h-10 overflow-hidden break-words text-sm font-semibold leading-5 text-content line-clamp-2 transition-colors group-hover:text-primary-700">
            {product.name}
          </h3>
          <p className="mt-1 h-4 truncate text-xs text-content-muted">
            SKU: <span className="font-mono text-neutral-600">{product.sku}</span>
          </p>
          <p className="mt-0.5 flex h-4 min-w-0 items-center gap-1 truncate font-mono text-[11px] text-content-muted">
            {product.barcode ? (
              <>
                <Barcode className="h-3 w-3 shrink-0 text-neutral-400" />
                <span className="truncate">{product.barcode}</span>
              </>
            ) : (
              <span aria-hidden="true" className="h-4" />
            )}
          </p>
        </div>
      </div>

      <div className="mt-auto min-w-0 border-t border-neutral-100 pt-3">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate whitespace-nowrap text-base font-bold tracking-[-0.02em] text-content tabular-nums sm:text-lg">
              {formatCurrency(product.sellingPrice)}
            </p>
            <p className="mt-0.5 h-4 truncate text-[11px] text-content-muted tabular-nums">
              GST {Number(product.gstRate) || 0}% · {formatStock(availableStock)}{" "}
              {product.unit || "units"}
            </p>
          </div>
          {cartQuantity > 0 ? (
            <span className="max-w-[44%] shrink-0 truncate rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-semibold text-primary-700 ring-1 ring-inset ring-primary-200 tabular-nums">
              In cart: {cartQuantity}
            </span>
          ) : outOfStock ? (
            <Badge tone="danger" className="min-h-5 shrink-0 px-2 py-0 text-[10px]">
              Out
            </Badge>
          ) : lowStock ? (
            <Badge tone="warning" className="min-h-5 shrink-0 px-2 py-0 text-[10px]">
              Low stock
            </Badge>
          ) : (
            <Badge tone="success" className="min-h-5 shrink-0 px-2 py-0 text-[10px]">
              In stock
            </Badge>
          )}
        </div>
        <Button
          size="sm"
          variant={outOfStock ? "secondary" : "primary"}
          className="mt-3 h-9 w-full"
          disabled={outOfStock || disabled}
          onClick={() => onAdd(product)}
          aria-label={`Add ${product.name} to cart`}
        >
          {!outOfStock && <Plus className="h-4 w-4" />}
          {outOfStock ? "Out of stock" : "Add to cart"}
        </Button>
      </div>
    </motion.article>
  );
};

export const ProductSearchPanel = ({
  search,
  onSearchChange,
  page,
  pagination,
  onPageChange,
  products,
  cartItems,
  loading,
  error,
  onRetry,
  onAdd,
  disabled = false,
  className = "",
  categories = [],
  categoryFilter = "",
  onCategoryChange,
  categoriesLoading = false,
  categoriesError = "",
  onRetryCategories,
  onClearFilters,
  totals = null,
  onQuantityChange,
  onRemove,
  onCheckout,
  checkoutDisabled = false,
}) => {
  const reducedMotion = useReducedMotion();
  const [mobileCartExpanded, setMobileCartExpanded] = useState(false);
  const cartQuantities = new Map(
    cartItems.map((item) => [item.productId, item.quantity])
  );
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const hasCartSummary = Boolean(totals && onCheckout);
  const pricingByProductId = new Map(
    (totals?.items || []).map((item) => [item.productId, item])
  );
  const categoryOptions = [
    { value: "", label: "All categories" },
    ...categories.map((category) => ({
      value: category._id,
      label: category.name,
    })),
  ];

  return (
    <section
      aria-label="Search and filter products"
      className={`flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden sm:gap-3 ${className}`}
    >
      <div className="shrink-0 space-y-2 rounded-card border border-outline bg-surface-muted/70 p-2 sm:space-y-2.5 sm:p-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(13rem,0.6fr)]">
          <Input
            id="posProductSearch"
            label="Product search"
            icon={Search}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search by name, SKU, or barcode"
            autoComplete="off"
            autoFocus
            rightElement={
              search ? (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search text"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : undefined
            }
            className="h-10 bg-surface sm:h-11"
          />
          <div className="hidden min-w-0 sm:block">
            <Select
              label="Category"
              aria-label="Filter products by category"
              value={categoryFilter}
              onChange={(event) => onCategoryChange?.(event.target.value)}
              options={categoryOptions}
              disabled={categoriesLoading}
              className="h-11 bg-surface"
            />
          </div>
        </div>

        {categories.length > 0 && (
          <div
            role="group"
            aria-label="Quick category filters"
            className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 touch-pan-x snap-x"
          >
            <button
              type="button"
              onClick={() => onCategoryChange?.("")}
              className={`inline-flex h-8 shrink-0 snap-start items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${
                categoryFilter === ""
                  ? "border-primary-600 bg-primary-600 text-white shadow-xs"
                  : "border-outline bg-surface text-neutral-600 hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
              }`}
            >
              All
            </button>
            {categories.map((category) => {
              const active = categoryFilter === category._id;
              return (
                <button
                  key={category._id}
                  type="button"
                  onClick={() => onCategoryChange?.(category._id)}
                  disabled={categoriesLoading}
                  className={`inline-flex h-8 shrink-0 snap-start items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary-600 bg-primary-600 text-white shadow-xs"
                      : "border-outline bg-surface text-neutral-600 hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
                  }`}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-2 px-0.5">
        <p className="text-xs text-content-muted">
          {!loading && !error && pagination?.total !== undefined
            ? `${pagination.total} ${pagination.total === 1 ? "product" : "products"} found · Live prices and available stock`
            : "Search product names, SKUs, or barcodes. Stock and prices reflect the latest product results."}
        </p>
        {(search || categoryFilter) && (
          <Button
            variant="outline"
            size="sm"
            onClick={onClearFilters}
            className="h-8 gap-1.5 px-2.5"
          >
            <X className="h-3.5 w-3.5" />
            Clear filters
          </Button>
        )}
      </div>

      {categoriesError && (
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-control border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800"
          role="alert"
        >
          <span>
            {categoriesError} Product search is still available without category
            filtering.
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetryCategories}
            className="h-8 gap-1.5 px-2.5"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Retry categories
          </Button>
        </div>
      )}

      <div
        className="no-scrollbar min-h-[7rem] flex-1 overflow-y-auto overscroll-contain scroll-smooth motion-reduce:scroll-auto"
        data-pagination-content="pos-products"
        role="region"
        aria-label="Product search results"
        tabIndex={0}
      >
        {loading ? (
          <div className="space-y-3" role="status" aria-live="polite" aria-busy="true">
            <p className="text-xs font-medium text-content-muted">
              Loading products…
            </p>
            <div className="grid grid-cols-1 gap-3 pb-1 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <ProductSkeletonCard key={idx} />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="flex min-h-full items-center justify-center px-3">
            <ErrorState message={error} onRetry={onRetry} />
          </div>
        ) : products.length === 0 ? (
          <div className="flex min-h-full items-center justify-center px-3">
            <EmptyState
              title={
                search || categoryFilter
                  ? "No matching products"
                  : "No products available"
              }
              description={
                search || categoryFilter
                  ? "Try another search or choose a different category."
                  : "Active products will appear here when available."
              }
              action={
                (search || categoryFilter) && onClearFilters ? (
                  <Button variant="outline" size="sm" onClick={onClearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 pb-1 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                cartQuantity={cartQuantities.get(product._id) || 0}
                onAdd={onAdd}
                disabled={disabled}
                reducedMotion={reducedMotion}
              />
            ))}
          </div>
        )}
      </div>

      <div className="w-full shrink-0 border-t border-neutral-100 pt-1">
        {!loading && !error && pagination && (
          <Pagination
            page={pagination.page || page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={onPageChange}
            scopeId="pos-products"
            scrollKey={JSON.stringify([search, categoryFilter])}
          />
        )}
      </div>

      {hasCartSummary && (
        <aside
          aria-label="Current cart preview"
          className="shrink-0 overflow-hidden rounded-card border border-primary-200/80 bg-surface shadow-card lg:hidden"
        >
          <button
            type="button"
            onClick={() => setMobileCartExpanded((current) => !current)}
            aria-expanded={mobileCartExpanded}
            className="flex w-full items-center justify-between gap-2 bg-surface-muted/80 px-3 py-2 text-left transition-colors hover:bg-primary-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white">
                <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-semibold text-content tabular-nums">
                  {cartCount} {cartCount === 1 ? "item" : "items"} in cart
                </p>
                <p className="truncate text-[11px] text-content-muted tabular-nums">
                  Subtotal {formatCurrency(totals.subtotal)}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-outline bg-surface px-2 py-0.5 text-[11px] font-semibold text-primary-700">
              {mobileCartExpanded ? "Hide cart" : "View cart"}
              {mobileCartExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
          </button>

          {mobileCartExpanded && (
            <div className="max-h-[24dvh] divide-y divide-neutral-100 overflow-y-auto overscroll-contain border-t border-outline px-3 sm:max-h-[30dvh]">
              {cartItems.length === 0 ? (
                <p className="py-4 text-center text-xs text-content-muted">
                  Your cart is empty. Add products from above.
                </p>
              ) : (
                cartItems.map((item) => {
                  const pricing = pricingByProductId.get(item.productId);
                  const maxQty = Math.floor(item.availableStock);
                  return (
                    <div
                      key={item.productId}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 sm:flex-nowrap"
                    >
                      <div className="min-w-0 flex-1 basis-[9rem]">
                        <p className="truncate text-xs font-semibold text-content">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-content-muted tabular-nums">
                          {formatCurrency(item.sellingPrice)} × {item.quantity}
                          {item.unit ? ` ${item.unit}` : ""}
                        </p>
                      </div>
                      <div className="ml-auto flex shrink-0 items-center gap-1.5">
                        {onQuantityChange && (
                          <div className="inline-flex items-center rounded-lg border border-outline bg-surface">
                            <button
                              type="button"
                              onClick={() => onQuantityChange(item.productId, item.quantity - 1)}
                              disabled={disabled || item.quantity <= 1}
                              aria-label={`Decrease ${item.name} quantity`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-l-lg text-neutral-600 hover:bg-primary-50 hover:text-primary-700 disabled:opacity-35"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-6 px-1 text-center text-xs font-bold text-content tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onQuantityChange(item.productId, item.quantity + 1)}
                              disabled={disabled || item.quantity >= maxQty}
                              aria-label={`Increase ${item.name} quantity`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-r-lg text-neutral-600 hover:bg-primary-50 hover:text-primary-700 disabled:opacity-35"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                        <span className="min-w-[3.75rem] text-right text-xs font-bold text-content tabular-nums">
                          {formatCurrency(
                            pricing?.lineTotal ?? item.sellingPrice * item.quantity
                          )}
                        </span>
                        {onRemove && (
                          <button
                            type="button"
                            onClick={() => onRemove(item.productId)}
                            disabled={disabled}
                            aria-label={`Remove ${item.name} from cart`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:bg-danger-50 hover:text-danger-700 disabled:opacity-35"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-outline bg-surface px-3 py-2">
            <div className="min-w-0 leading-tight">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                Payable
              </p>
              <p className="truncate text-sm font-bold text-primary-700 tabular-nums">
                {formatCurrency(totals.total)}
              </p>
            </div>
            <Button
              size="sm"
              onClick={onCheckout}
              disabled={checkoutDisabled || cartItems.length === 0}
              className="h-9 shrink-0 px-3.5 text-xs"
            >
              Checkout
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </aside>
      )}
    </section>
  );
};
