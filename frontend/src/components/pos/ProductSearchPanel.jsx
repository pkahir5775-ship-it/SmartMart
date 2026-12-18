import { Barcode, Plus, RotateCw, Search } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { formatCurrency } from "../../utils/formatCurrency";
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
    className="flex h-56 min-w-0 flex-col justify-between rounded-card border border-outline bg-surface p-3.5 shadow-card sm:p-4 animate-pulse motion-reduce:animate-none"
  >
    <div className="flex h-[5.25rem] items-start gap-3">
      <div className="h-13 w-13 shrink-0 rounded-control bg-neutral-100" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-4/5 rounded bg-neutral-200/80" />
        <div className="h-3 w-3/5 rounded bg-neutral-100" />
        <div className="h-3 w-1/2 rounded bg-neutral-100" />
      </div>
    </div>
    <div className="space-y-2.5 pt-3">
      <div className="h-5 w-24 rounded bg-neutral-200/80" />
      <div className="h-3 w-32 rounded bg-neutral-100" />
      <div className="h-9 w-full rounded-control bg-neutral-100" />
    </div>
  </div>
);

const ProductCard = ({ product, cartQuantity, onAdd, disabled, reducedMotion }) => {
  const availableStock = product.availableStock ?? product.totalStock;
  const outOfStock = Math.floor(Number(availableStock) || 0) < 1;

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.14, ease: "easeOut" }}
      className="group flex h-56 min-w-0 flex-col overflow-hidden rounded-card border border-outline bg-surface p-3.5 shadow-card transition-[border-color,background-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-primary-200 hover:bg-primary-50/20 hover:shadow-[var(--shadow-card-hover)] active:translate-y-0 active:scale-[0.99] motion-reduce:transform-none sm:p-4"
    >
      <div className="flex h-[5.25rem] min-w-0 items-start gap-3">
        <SafeProductImage
          src={product.imageUrl}
          alt=""
          className="h-13 w-13 shrink-0 rounded-control border border-neutral-100 bg-surface-muted p-1 object-contain"
          fallbackClassName="flex h-13 w-13 shrink-0 items-center justify-center rounded-control bg-neutral-100 text-neutral-500"
          iconClassName="h-6 w-6"
        />
        <div className="h-full min-w-0 flex-1 overflow-hidden">
          <h3 className="h-10 overflow-hidden break-words text-sm font-semibold leading-5 text-content line-clamp-2 group-hover:text-primary-700">
            {product.name}
          </h3>
          <p className="mt-1 h-4 truncate text-xs text-content-muted">
            SKU: {product.sku}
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

      <div className="mt-auto min-w-0 pt-3">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate whitespace-nowrap text-base font-semibold text-content tabular-nums sm:text-lg">
              {formatCurrency(product.sellingPrice)}
            </p>
            <p className="h-4 truncate text-xs text-content-muted tabular-nums">
              GST {Number(product.gstRate) || 0}% · {formatStock(availableStock)}{" "}
              {product.unit || "units"} available
            </p>
          </div>
          {cartQuantity > 0 && (
            <span className="max-w-[42%] shrink-0 truncate rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-700 ring-1 ring-primary-100 tabular-nums">
              In cart: {cartQuantity}
            </span>
          )}
        </div>
        <Button
          size="sm"
          className="mt-3 h-9 w-full"
          disabled={outOfStock || disabled}
          onClick={() => onAdd(product)}
          aria-label={`Add ${product.name} to cart`}
        >
          <Plus className="h-4 w-4" />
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
}) => {
  const reducedMotion = useReducedMotion();
  const cartQuantities = new Map(
    cartItems.map((item) => [item.productId, item.quantity])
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
      className={`flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden ${className}`}
    >
      <div className="grid shrink-0 gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(13rem,0.6fr)]">
        <Input
          id="posProductSearch"
          label="Product search"
          icon={Search}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by name, SKU, or barcode"
          autoComplete="off"
          autoFocus
          className="h-11"
        />
        <Select
          label="Category"
          aria-label="Filter products by category"
          value={categoryFilter}
          onChange={(event) => onCategoryChange?.(event.target.value)}
          options={categoryOptions}
          disabled={categoriesLoading}
        />
      </div>

      <div className="flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-content-muted">
          Search product names, SKUs, or barcodes. Stock and prices reflect the
          latest product results.
        </p>
        {(search || categoryFilter) && (
          <Button
            variant="outline"
            size="sm"
            onClick={onClearFilters}
            className="h-8 px-2.5"
          >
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
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth motion-reduce:scroll-auto"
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
            <div className="grid grid-cols-1 gap-3 pb-1 sm:grid-cols-2 xl:grid-cols-3">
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
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 pb-1 sm:grid-cols-2 xl:grid-cols-3">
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

      <div className="flex shrink-0 items-center justify-center">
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
    </section>
  );
};
