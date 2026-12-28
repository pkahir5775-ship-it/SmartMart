import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Barcode,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  PackageOpen,
  Plus,
  RotateCw,
  Search,
  SearchX,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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

const GRID_CLASS =
  "grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4";

const ProductSkeletonCard = () => (
  <div
    aria-hidden="true"
    className="flex min-h-[11.25rem] min-w-0 flex-col justify-between rounded-card border border-outline bg-surface p-2.5 shadow-card sm:min-h-56 sm:p-3.5"
  >
    <div className="flex items-start gap-2.5 min-[360px]:flex-col min-[360px]:gap-2 sm:flex-row sm:gap-3">
      <div className="sm-shimmer h-15 w-15 shrink-0 rounded-control min-[360px]:h-16 min-[360px]:w-full sm:h-16 sm:w-16" />
      <div className="w-full min-w-0 flex-1 space-y-2">
        <div className="sm-shimmer h-3.5 w-14 rounded-md" />
        <div className="sm-shimmer h-3.5 w-4/5 rounded-md" />
        <div className="sm-shimmer h-3 w-3/5 rounded-md" />
      </div>
    </div>
    <div className="mt-3 space-y-2.5 border-t border-neutral-100 pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1.5">
          <div className="sm-shimmer h-4.5 w-20 rounded-md" />
          <div className="sm-shimmer h-3 w-24 rounded-md" />
        </div>
        <div className="sm-shimmer h-5 w-14 rounded-full" />
      </div>
      <div className="sm-shimmer h-9 w-full rounded-control" />
    </div>
  </div>
);

const CategoryChipsSkeleton = () => (
  <div aria-hidden="true" className="flex items-center gap-1.5 overflow-hidden pb-0.5">
    {["w-11", "w-20", "w-24", "w-16", "w-22"].map((widthClass, idx) => (
      <div
        key={idx}
        className={`sm-shimmer h-7.5 shrink-0 rounded-full ${widthClass}`}
      />
    ))}
  </div>
);

const ProductCard = ({ product, cartQuantity, onAdd, disabled, reducedMotion }) => {
  const [justAdded, setJustAdded] = useState(false);
  const feedbackTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const availableStock = product.availableStock ?? product.totalStock;
  const numericStock = Math.floor(Number(availableStock) || 0);
  const outOfStock = numericStock < 1;
  const lowStock = !outOfStock && numericStock <= 5;
  const categoryName =
    typeof product.categoryId === "object" ? product.categoryId?.name || "" : "";

  const handleAddClick = () => {
    if (outOfStock || disabled) return;
    onAdd(product);
    setJustAdded(true);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setJustAdded(false);
    }, 700);
  };

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.16, ease: "easeOut" }}
      className={`group flex min-w-0 flex-col overflow-hidden rounded-card border bg-surface p-2.5 shadow-card transition-[border-color,background-color,box-shadow,transform] duration-150 sm:min-h-56 sm:p-3.5 ${
        outOfStock
          ? "border-outline/80 bg-surface-muted/65"
          : cartQuantity > 0
            ? "border-primary-300/90 bg-primary-50/[0.18] ring-1 ring-inset ring-primary-100 hover:-translate-y-0.5 hover:border-primary-400 hover:shadow-[var(--shadow-card-hover)]"
            : "border-outline hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-[var(--shadow-card-hover)]"
      } active:translate-y-0 motion-reduce:transform-none`}
    >
      {/* Top: Consistent image frame + product identity */}
      <div className="flex min-w-0 items-start gap-2.5 min-[360px]:flex-col min-[360px]:items-stretch min-[360px]:gap-2 sm:flex-row sm:items-start sm:gap-3">
        <div
          className={`relative flex shrink-0 items-center justify-center rounded-control border p-1.5 transition-colors ${
            outOfStock
              ? "border-outline/70 bg-neutral-100/70"
              : "border-outline/80 bg-surface-muted/90 group-hover:border-primary-100 group-hover:bg-primary-50/40"
          } h-16 w-16 min-[360px]:h-18 min-[360px]:w-full sm:h-16 sm:w-16`}
        >
          <SafeProductImage
            src={product.imageUrl}
            alt=""
            className={`h-13 w-13 shrink-0 rounded-lg object-contain transition-transform duration-200 motion-reduce:transform-none ${
              outOfStock ? "opacity-55 grayscale-[30%]" : "group-hover:scale-105"
            }`}
            fallbackClassName="flex h-13 w-13 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-400"
            iconClassName="h-6 w-6"
          />

          {cartQuantity > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white shadow-xs ring-2 ring-surface tabular-nums min-[360px]:top-1.5 min-[360px]:right-1.5 sm:-top-1.5 sm:-right-1.5"
            >
              {cartQuantity}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {categoryName && (
            <span
              title={categoryName}
              className="mb-1 inline-block max-w-full truncate rounded-md border border-primary-100 bg-primary-50/75 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-primary-700"
            >
              {categoryName}
            </span>
          )}
          <h3
            className={`h-10 overflow-hidden break-words text-[13px] font-semibold leading-5 line-clamp-2 transition-colors sm:text-[13.5px] ${
              outOfStock
                ? "text-neutral-600"
                : "text-content group-hover:text-primary-700"
            }`}
          >
            {product.name}
          </h3>
          <p className="mt-0.5 h-4 truncate text-[11px] text-content-muted">
            <span className="font-medium text-neutral-400">SKU </span>
            <span className="font-mono font-medium text-neutral-600">
              {product.sku}
            </span>
          </p>
          <p className="flex h-3.5 min-w-0 items-center gap-1 truncate font-mono text-[10.5px] text-neutral-400 max-sm:hidden">
            {product.barcode ? (
              <>
                <Barcode className="h-3 w-3 shrink-0 text-neutral-400" aria-hidden="true" />
                <span className="truncate">{product.barcode}</span>
              </>
            ) : (
              <span aria-hidden="true" className="h-3.5" />
            )}
          </p>
        </div>
      </div>

      {/* Bottom: Price, stock status, and Add to Cart */}
      <div className="mt-auto min-w-0 border-t border-neutral-100 pt-2.5 sm:pt-3">
        <div className="flex items-center justify-between gap-1.5">
          <p
            className={`min-w-0 truncate whitespace-nowrap text-[15px] font-bold leading-none tracking-[-0.02em] tabular-nums sm:text-[17px] ${
              outOfStock ? "text-neutral-500" : "text-content"
            }`}
          >
            {formatCurrency(product.sellingPrice)}
          </p>

          {cartQuantity > 0 ? (
            <span className="shrink-0 whitespace-nowrap rounded-full border border-primary-200/90 bg-primary-50 px-1.5 py-0.5 text-[10px] font-semibold leading-4 text-primary-700 tabular-nums sm:px-2">
              In cart: {cartQuantity}
            </span>
          ) : outOfStock ? (
            <Badge
              tone="danger"
              dot
              className="min-h-5 shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px]"
            >
              Out
            </Badge>
          ) : lowStock ? (
            <Badge
              tone="warning"
              dot
              className="min-h-5 shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px]"
            >
              Low
            </Badge>
          ) : (
            <Badge
              tone="success"
              dot
              className="min-h-5 shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px]"
            >
              In stock
            </Badge>
          )}
        </div>
        <p className="mt-1 truncate text-[10.5px] leading-tight text-content-muted tabular-nums sm:text-[11px]">
          {formatStock(availableStock)} {product.unit || "units"}
          <span className="text-neutral-300"> · </span>
          GST {Number(product.gstRate) || 0}%
        </p>

        <Button
          size="sm"
          variant={outOfStock ? "secondary" : justAdded ? "outline" : "primary"}
          className={`mt-2.5 h-8.5 w-full text-xs font-semibold sm:mt-3 sm:h-9 ${
            justAdded && !outOfStock
              ? "border-success-200 bg-success-50 text-success-800 hover:border-success-200 hover:bg-success-50 hover:text-success-800"
              : outOfStock
                ? "bg-neutral-100 text-neutral-500 ring-neutral-200/80"
                : ""
          }`}
          disabled={outOfStock || disabled}
          onClick={handleAddClick}
          aria-label={`Add ${product.name} to cart`}
        >
          {outOfStock ? (
            "Out of stock"
          ) : justAdded ? (
            <>
              <Check className="h-3.5 w-3.5 text-success-700" aria-hidden="true" />
              Added
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add to cart
            </>
          )}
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
  const activeCategoryName = categoryFilter
    ? categories.find((category) => category._id === categoryFilter)?.name || ""
    : "";
  const hasActiveFilters = Boolean(search || categoryFilter);

  const pageNumber = pagination?.page || page || 1;
  const pageLimit = pagination?.limit || 24;
  const totalResults = pagination?.total;
  const rangeStart =
    totalResults > 0 ? (pageNumber - 1) * pageLimit + 1 : 0;
  const rangeEnd =
    totalResults > 0 ? Math.min(totalResults, rangeStart + products.length - 1) : 0;

  return (
    <section
      aria-label="Search and filter products"
      className={`flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden sm:gap-2.5 ${className}`}
    >
      {/* Sticky Search & Category Controls */}
      <div className="shrink-0 space-y-2 rounded-card border border-outline bg-surface-muted/75 p-2 sm:space-y-2.5 sm:p-3">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1.6fr)_minmax(12rem,0.65fr)] sm:gap-2.5">
          <div className="min-w-0">
            <label htmlFor="posProductSearch" className="sr-only">
              Product search
            </label>
            <Input
              id="posProductSearch"
              icon={Search}
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search name, SKU, or barcode"
              autoComplete="off"
              autoFocus
              rightElement={
                search ? (
                  <button
                    type="button"
                    onClick={() => onSearchChange("")}
                    aria-label="Clear search text"
                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : undefined
              }
              className="h-10 bg-surface text-sm sm:h-10.5"
            />
          </div>
          <div className="hidden min-w-0 sm:block">
            <Select
              aria-label="Filter products by category"
              value={categoryFilter}
              onChange={(event) => onCategoryChange?.(event.target.value)}
              options={categoryOptions}
              disabled={categoriesLoading}
              className="h-10.5 bg-surface text-sm"
            />
          </div>
        </div>

        {/* Category filter chips */}
        {categoriesLoading && categories.length === 0 ? (
          <CategoryChipsSkeleton />
        ) : (
          categories.length > 0 && (
            <div
              role="group"
              aria-label="Quick category filters"
              className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 touch-pan-x snap-x"
            >
              <button
                type="button"
                aria-pressed={categoryFilter === ""}
                onClick={() => onCategoryChange?.("")}
                className={`inline-flex h-7.5 shrink-0 cursor-pointer snap-start items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1 ${
                  categoryFilter === ""
                    ? "border-primary-600 bg-primary-600 text-white shadow-xs"
                    : "border-outline bg-surface text-neutral-700 hover:border-primary-200 hover:bg-primary-50/70 hover:text-primary-700"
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
                    aria-pressed={active}
                    onClick={() => onCategoryChange?.(category._id)}
                    disabled={categoriesLoading}
                    className={`inline-flex h-7.5 shrink-0 cursor-pointer snap-start items-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${
                      active
                        ? "border-primary-600 bg-primary-600 text-white shadow-xs"
                        : "border-outline bg-surface text-neutral-700 hover:border-primary-200 hover:bg-primary-50/70 hover:text-primary-700"
                    }`}
                  >
                    {category.name}
                  </button>
                );
              })}
            </div>
          )
        )}
      </div>

      {/* Results meta & clear filters bar */}
      <div className="flex min-h-6 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5">
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-content-muted sm:text-xs">
          {!loading && !error && totalResults !== undefined ? (
            <>
              <span className="font-medium text-neutral-700 tabular-nums">
                {totalResults === 0
                  ? "0 products"
                  : rangeEnd >= rangeStart
                    ? `Showing ${rangeStart}–${rangeEnd} of ${totalResults}`
                    : `${totalResults} ${totalResults === 1 ? "product" : "products"}`}
              </span>
              {activeCategoryName && (
                <span className="inline-flex max-w-[10rem] items-center truncate rounded-full bg-primary-50 px-2 py-0.5 text-[10.5px] font-semibold text-primary-700">
                  {activeCategoryName}
                </span>
              )}
              {search && (
                <span className="hidden truncate text-content-muted min-[480px]:inline">
                  for “<span className="font-medium text-neutral-700">{search}</span>”
                </span>
              )}
            </>
          ) : loading ? (
            <span>Searching catalog…</span>
          ) : (
            <span>Search by product name, SKU, or barcode</span>
          )}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex h-6.5 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-outline bg-surface px-2.5 text-[11px] font-medium text-neutral-600 transition-colors hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>

      {/* Category load error banner */}
      {categoriesError && (
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-control border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800"
          role="alert"
        >
          <span className="min-w-0 flex-1">
            {categoriesError} Product search is still available without category
            filtering.
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetryCategories}
            className="h-7.5 shrink-0 gap-1.5 border-warning-200 bg-surface px-2.5 text-xs text-warning-800 hover:border-warning-700/30 hover:bg-warning-100/60"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {/* Scrollable Results Grid */}
      <div
        className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-control scroll-smooth focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 motion-reduce:scroll-auto"
        data-pagination-content="pos-products"
        role="region"
        aria-label="Product search results"
        tabIndex={0}
      >
        {loading ? (
          <div className="space-y-2.5 pb-1" role="status" aria-live="polite" aria-busy="true">
            <span className="sr-only">Loading products…</span>
            <div className={GRID_CLASS}>
              {Array.from({ length: 8 }).map((_, idx) => (
                <ProductSkeletonCard key={idx} />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="flex min-h-full items-center justify-center px-2 py-6">
            <ErrorState message={error} onRetry={onRetry} />
          </div>
        ) : products.length === 0 ? (
          <div className="flex min-h-full items-center justify-center px-2 py-6">
            <EmptyState
              icon={hasActiveFilters ? SearchX : PackageOpen}
              title={
                hasActiveFilters
                  ? "No matching products"
                  : "No products available"
              }
              description={
                hasActiveFilters
                  ? "No products matched your current search or category filter. Try a different keyword or reset filters."
                  : "Active catalog products will appear here once they are available."
              }
              action={
                hasActiveFilters && onClearFilters ? (
                  <Button variant="outline" size="sm" onClick={onClearFilters}>
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className={`${GRID_CLASS} pb-2 pt-0.5`}>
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

      {/* Pagination Footer (only shown when results span multiple pages) */}
      {!loading && !error && pagination && pagination.totalPages > 1 && (
        <div className="w-full shrink-0 border-t border-outline/80 pt-0.5 [&_nav]:mt-1.5 [&_nav]:border-t-0 [&_nav]:pt-1.5 [&_p]:mt-1.5">
          <Pagination
            page={pagination.page || page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={onPageChange}
            scopeId="pos-products"
            scrollKey={JSON.stringify([search, categoryFilter])}
          />
        </div>
      )}

      {/* Mobile / Tablet Compact Cart Summary Drawer */}
      {hasCartSummary && (
        <aside
          aria-label="Current cart preview"
          className="shrink-0 overflow-hidden rounded-card border border-primary-200/80 bg-surface shadow-card lg:hidden [@media(max-height:460px)]:hidden"
        >
          <div className="flex w-full items-center justify-between gap-2 bg-surface-muted/80 px-2.5 py-2 sm:px-3">
            <button
              type="button"
              onClick={() => setMobileCartExpanded((current) => !current)}
              aria-expanded={mobileCartExpanded}
              className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-control py-0.5 text-left transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-white min-[360px]:flex">
                  <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="truncate whitespace-nowrap text-xs font-semibold text-content tabular-nums">
                    {cartCount} {cartCount === 1 ? "item" : "items"}
                    <span className="hidden min-[400px]:inline"> in cart</span>
                  </p>
                  <p className="truncate whitespace-nowrap text-[11px] text-content-muted tabular-nums">
                    <span className="hidden min-[380px]:inline">Payable </span>
                    <span className="font-semibold text-primary-700">
                      {formatCurrency(totals.total)}
                    </span>
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-outline bg-surface px-2 py-0.5 text-[11px] font-semibold text-primary-700">
                {mobileCartExpanded ? "Hide" : "Items"}
                {mobileCartExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
            </button>

            <span aria-hidden="true" className="hidden h-5 w-px shrink-0 bg-outline min-[400px]:block" />

            <Button
              size="sm"
              onClick={onCheckout}
              disabled={checkoutDisabled || cartItems.length === 0}
              className="h-8 shrink-0 gap-1 px-2.5 text-[11px] font-semibold min-[400px]:px-3"
            >
              Checkout
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Button>
          </div>

          <AnimatePresence initial={false}>
            {mobileCartExpanded && (
              <motion.div
                key="mobile-cart-items"
                initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                className="overflow-hidden border-t border-outline"
              >
                <div className="no-scrollbar max-h-[24dvh] divide-y divide-neutral-100 overflow-y-auto overscroll-contain px-3 sm:max-h-[28dvh]">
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
                                  onClick={() =>
                                    onQuantityChange(item.productId, item.quantity - 1)
                                  }
                                  disabled={disabled || item.quantity <= 1}
                                  aria-label={`Decrease ${item.name} quantity`}
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-l-lg text-neutral-600 transition-colors hover:bg-primary-50 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-35"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-6 px-1 text-center text-xs font-bold text-content tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuantityChange(item.productId, item.quantity + 1)
                                  }
                                  disabled={disabled || item.quantity >= maxQty}
                                  aria-label={`Increase ${item.name} quantity`}
                                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-r-lg text-neutral-600 transition-colors hover:bg-primary-50 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-35"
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
                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-danger-50 hover:text-danger-700 disabled:cursor-not-allowed disabled:opacity-35"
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
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      )}
    </section>
  );
};
