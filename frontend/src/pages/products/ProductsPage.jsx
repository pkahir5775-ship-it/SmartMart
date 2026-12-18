import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  Barcode,
  Edit2,
  Eye,
  Plus,
  Power,
  Search,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { getCategories } from "../../api/category.api";
import {
  createProduct,
  deleteUploadedProductImage,
  deleteProduct,
  getProducts,
  toggleProductStatus,
  uploadProductImage,
  updateProduct,
} from "../../api/product.api";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
import { PageTransition } from "../../components/motion/PageTransition";
import { AnimatedCard } from "../../components/motion/AnimatedCard";
import { PageBanner } from "../../components/common/PageHeader";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Select } from "../../components/common/Select";
import { LoadingState, TableSkeleton } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { SafeProductImage } from "../../components/products/SafeProductImage";
import { Pagination } from "../../components/common/Pagination";
import { ProductFormModal } from "../../components/products/ProductFormModal";
import { ProductDetailModal } from "../../components/products/ProductDetailModal";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const SORT_OPTIONS = [
  { value: "createdAt:desc", label: "Newest First" },
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "name:desc", label: "Name (Z–A)" },
  { value: "sellingPrice:asc", label: "Price: Low to High" },
  { value: "sellingPrice:desc", label: "Price: High to Low" },
  { value: "sku:asc", label: "SKU (A–Z)" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All Status" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

const EASE = [0.22, 1, 0.36, 1];

export const ProductsPage = () => {
  const reducedMotion = useReducedMotion();
  const [refreshKey, setRefreshKey] = useState(0);
  const [categoriesRefreshKey, setCategoriesRefreshKey] = useState(0);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortOption, setSortOption] = useState("createdAt:desc");
  const [page, setPage] = useState(1);

  // UI-only state: mobile filter bottom sheet
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeFilterCount = [
    search.trim().length > 0,
    Boolean(categoryFilter),
    statusFilter !== "all",
    sortOption !== "createdAt:desc",
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("");
    setStatusFilter("all");
    setSortOption("createdAt:desc");
    setPage(1);
  };

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cleanupWarning, setCleanupWarning] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [viewingProduct, setViewingProduct] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const debouncedSearch = useDebounce(search, 300);
  const refreshProducts = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  const refreshCategories = useCallback(() => {
    setRefreshKey((current) => current + 1);
    setCategoriesRefreshKey((current) => current + 1);
  }, []);
  useDashboardSync(
    [DASHBOARD_EVENTS.PRODUCTS_CHANGED, DASHBOARD_EVENTS.INVENTORY_CHANGED],
    refreshProducts,
  );
  useDashboardSync([DASHBOARD_EVENTS.CATEGORIES_CHANGED], refreshCategories);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    const [sortBy, sortOrder] = sortOption.split(":");
    try {
      const response = await getProducts({
        search: debouncedSearch,
        categoryId: categoryFilter,
        isActive: statusFilter,
        sortBy,
        sortOrder,
        page,
        limit: 12,
      });
      const nextProducts = response.data.products || [];
      setProducts(nextProducts);
      setViewingProduct((current) =>
        current
          ? nextProducts.find((product) => product._id === current._id) || current
          : current,
      );
      setPagination(
        response.data.pagination || { page: 1, totalPages: 1, total: 0 },
      );
    } catch (err) {
      setError(err.message || "Unable to load products.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, statusFilter, sortOption, page]);

  useEffect(() => {
    let active = true;
    getCategories({ isActive: "all", limit: 100 })
      .then((response) => {
        if (active) setCategories(response.data.categories || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [categoriesRefreshKey]);

  useEffect(() => {
    let active = true;
    const [sortBy, sortOrder] = sortOption.split(":");
    getProducts({
      search: debouncedSearch,
      categoryId: categoryFilter,
      isActive: statusFilter,
      sortBy,
      sortOrder,
      page,
      limit: 12,
    })
      .then((response) => {
        if (!active) return;
        const nextProducts = response.data.products || [];
        setProducts(nextProducts);
        setViewingProduct((current) =>
          current
            ? nextProducts.find((product) => product._id === current._id) || current
            : current,
        );
        setPagination(
          response.data.pagination || { page: 1, totalPages: 1, total: 0 },
        );
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load products.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, categoryFilter, statusFilter, sortOption, page, refreshKey]);

  // UI-only: close the filter sheet with Escape
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtersOpen]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (product) => {
    setEditingProduct(product);
    setFormOpen(true);
  };

  const handleSaveProduct = async (payload, onUploadProgress) => {
    setSubmitting(true);
    setCleanupWarning("");
    const { imageFile, ...productPayload } = payload;
    let uploadedImage = null;
    try {
      if (imageFile) {
        const uploadResponse = await uploadProductImage(
          imageFile,
          onUploadProgress,
        );
        uploadedImage = uploadResponse.data.image;
        productPayload.imageUrl = uploadedImage.imageUrl;
        productPayload.cloudinaryPublicId = uploadedImage.cloudinaryPublicId;
      }

      let saveResponse;
      if (editingProduct) {
        saveResponse = await updateProduct(editingProduct._id, productPayload);
        setNotice(`Product "${productPayload.name}" updated.`);
      } else {
        saveResponse = await createProduct(productPayload);
        setNotice(`Product "${productPayload.name}" created.`);
      }
      setCleanupWarning(saveResponse.data?.warning || "");
      setFormOpen(false);
      await loadProducts();
    } catch (saveError) {
      if (uploadedImage?.cloudinaryPublicId) {
        try {
          await deleteUploadedProductImage(uploadedImage.cloudinaryPublicId);
        } catch (cleanupError) {
          saveError.message = `${saveError.message} Temporary image cleanup also failed: ${cleanupError.message}`;
        }
      }
      throw saveError;
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmTarget) return;
    setConfirmLoading(true);
    setError("");
    try {
      if (confirmTarget.type === "delete") {
        const response = await deleteProduct(confirmTarget.product._id);
        setCleanupWarning(response.data?.warning || "");
        setNotice(`Product "${confirmTarget.product.name}" deleted.`);
      } else {
        const nextActive = !confirmTarget.product.isActive;
        await toggleProductStatus(confirmTarget.product._id, nextActive);
        setNotice(
          `Product "${confirmTarget.product.name}" ${
            nextActive ? "activated" : "deactivated"
          }.`,
        );
      }
      setConfirmTarget(null);
      await loadProducts();
    } catch (err) {
      setError(err.message || "Action failed.");
      setConfirmTarget(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const categoryFilterOptions = [
    { value: "", label: "All Categories" },
    ...categories.map((cat) => ({ value: cat._id, label: cat.name })),
  ];

  // UI-only: labels for active-filter chips
  const activeChips = [
    search.trim()
      ? {
          key: "search",
          label: `“${search.trim()}”`,
          onRemove: () => {
            setSearch("");
            setPage(1);
          },
        }
      : null,
    categoryFilter
      ? {
          key: "category",
          label:
            categories.find((c) => c._id === categoryFilter)?.name ||
            "Category",
          onRemove: () => {
            setCategoryFilter("");
            setPage(1);
          },
        }
      : null,
    statusFilter !== "all"
      ? {
          key: "status",
          label: statusFilter === "true" ? "Active" : "Inactive",
          onRemove: () => {
            setStatusFilter("all");
            setPage(1);
          },
        }
      : null,
    sortOption !== "createdAt:desc"
      ? {
          key: "sort",
          label:
            SORT_OPTIONS.find((o) => o.value === sortOption)?.label || "Sorted",
          onRemove: () => {
            setSortOption("createdAt:desc");
            setPage(1);
          },
        }
      : null,
  ].filter(Boolean);

  const categorySelect = (
    <Select
      aria-label="Filter by category"
      value={categoryFilter}
      onChange={(e) => {
        setCategoryFilter(e.target.value);
        setPage(1);
      }}
      options={categoryFilterOptions}
    />
  );
  const statusSelect = (
    <Select
      aria-label="Filter by status"
      value={statusFilter}
      onChange={(e) => {
        setStatusFilter(e.target.value);
        setPage(1);
      }}
      options={STATUS_OPTIONS}
    />
  );
  const sortSelect = (
    <Select
      aria-label="Sort products"
      value={sortOption}
      onChange={(e) => {
        setSortOption(e.target.value);
        setPage(1);
      }}
      options={SORT_OPTIONS}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title="Products"
            subtitle="Manage store SKUs, barcodes, pricing, GST rates, and stock thresholds."
            actions={
              <Button onClick={handleOpenAdd}>
                <Plus className="h-4 w-4" />
                Add Product
              </Button>
            }
          />

          <NoticeBanner
            message={notice}
            tone="success"
            onDismiss={() => setNotice("")}
          />
          <NoticeBanner
            message={cleanupWarning}
            tone="warning"
            onDismiss={() => setCleanupWarning("")}
          />

          <AnimatedCard>
            {/* Mobile: search + Filters button (opens bottom sheet) */}
            <div className="mb-5 space-y-3 sm:hidden">
              <div className="flex gap-2">
                <div className="group relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search name, SKU, barcode"
                    className="sm-input pl-9"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  aria-haspopup="dialog"
                  className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-control border border-outline bg-surface px-3.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold text-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Tablet & desktop: always-visible filter bar */}
            <div className="sm-filter-bar mb-5 hidden grid-cols-3 gap-3 sm:grid lg:grid-cols-12">
              <div className="group relative sm:col-span-3 lg:col-span-5">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by product name, SKU, or barcode..."
                  className="sm-input pl-10"
                />
              </div>
              <div className="lg:col-span-3">{categorySelect}</div>
              <div className="lg:col-span-2">{statusSelect}</div>
              <div className="lg:col-span-2">{sortSelect}</div>
            </div>

            {/* Active filter chips (all breakpoints) */}
            <AnimatePresence initial={false}>
              {activeChips.length > 0 && (
                <motion.div
                  key="chips"
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                  className="-mt-2 mb-5 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {activeChips.map((chip) => (
                      <span
                        key={chip.key}
                        className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary-50 py-1 pr-1 pl-3 text-xs font-medium text-primary-700 ring-1 ring-primary-100 ring-inset"
                      >
                        <span className="truncate">{chip.label}</span>
                        <button
                          type="button"
                          onClick={chip.onRemove}
                          aria-label={`Remove filter ${chip.label}`}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-primary-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset all
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {loading ? (
              <>
                <div className="hidden lg:block">
                  <TableSkeleton rows={6} columns={8} />
                </div>
                <div className="lg:hidden">
                  <LoadingState label="Loading products..." />
                </div>
              </>
            ) : error ? (
              <ErrorState message={error} onRetry={loadProducts} />
            ) : products.length === 0 ? (
              <EmptyState
                title="No products found"
                description="Add your first product or adjust your search and category filters."
                action={
                  <Button size="sm" onClick={handleOpenAdd}>
                    <Plus className="h-4 w-4" />
                    Add Product
                  </Button>
                }
              />
            ) : (
              <>
                {/* Desktop Table (scroll container for the sticky header) */}
                <div className="sm-table-wrap hidden max-h-[70vh] overflow-auto lg:block">
                  <table
                    className="sm-table sm-table-sticky"
                    data-pagination-content="products"
                  >
                    <thead>
                      <tr>
                        <th className="pl-5">Product</th>
                        <th>SKU</th>
                        <th>Barcode</th>
                        <th>Category</th>
                        <th className="text-right">Cost</th>
                        <th className="text-right">Selling</th>
                        <th className="text-center">GST</th>
                        <th className="text-center">Status</th>
                        <th className="pr-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map((product) => (
                        <tr key={product._id}>
                          <td className="pl-5">
                            <div className="flex items-center gap-3">
                              <SafeProductImage
                                src={product.imageUrl}
                                alt={product.name}
                                className="h-10 w-10 shrink-0 rounded-control object-cover ring-1 ring-outline"
                                fallbackClassName="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-surface-muted text-neutral-500 ring-1 ring-outline ring-inset"
                                iconClassName="h-[18px] w-[18px]"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-content">
                                  {product.name}
                                </p>
                                <p className="mt-0.5 text-xs text-content-muted">
                                  {product.brand || product.unit}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="rounded-md bg-neutral-100 px-2 py-1 font-mono text-xs whitespace-nowrap text-neutral-700">
                              {product.sku}
                            </span>
                          </td>
                          <td className="font-mono text-xs text-content-muted">
                            {product.barcode || "—"}
                          </td>
                          <td className="text-neutral-600">
                            {product.categoryId?.name || "—"}
                          </td>
                          <td className="text-right whitespace-nowrap text-content-muted tabular-nums">
                            {formatCurrency(product.costPrice)}
                          </td>
                          <td className="text-right font-semibold whitespace-nowrap text-content tabular-nums">
                            {formatCurrency(product.sellingPrice)}
                          </td>
                          <td className="text-center">
                            <span className="inline-flex rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-700 tabular-nums">
                              {product.gstRate}%
                            </span>
                          </td>
                          <td className="text-center">
                            <Badge
                              tone={product.isActive ? "success" : "neutral"}
                            >
                              {product.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </td>
                          <td className="pr-5 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => setViewingProduct(product)}
                                className="sm-icon-btn"
                                title="View product"
                                aria-label="View product"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(product)}
                                className="sm-icon-btn hover:bg-primary-50 hover:text-primary-700"
                                title="Edit product"
                                aria-label="Edit product"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmTarget({ type: "status", product })
                                }
                                className="sm-icon-btn hover:bg-warning-50 hover:text-warning-700"
                                title={
                                  product.isActive ? "Deactivate" : "Activate"
                                }
                                aria-label={
                                  product.isActive
                                    ? "Deactivate product"
                                    : "Activate product"
                                }
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmTarget({ type: "delete", product })
                                }
                                className="sm-icon-btn hover:bg-danger-50 hover:text-danger-700"
                                title="Delete product"
                                aria-label="Delete product"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Cards */}
                <div
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:hidden"
                  data-pagination-content="products"
                >
                  {products.map((product) => (
                    <div
                      key={product._id}
                      className="sm-mobile-card flex min-w-0 flex-col"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <SafeProductImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="h-12 w-12 shrink-0 rounded-control object-cover ring-1 ring-outline"
                            fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-surface-muted text-neutral-500 ring-1 ring-outline ring-inset"
                            iconClassName="h-5 w-5"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-content">
                              {product.name}
                            </p>
                            <p className="truncate text-xs text-content-muted">
                              {product.categoryId?.name || "Uncategorized"}
                            </p>
                          </div>
                        </div>
                        <Badge tone={product.isActive ? "success" : "neutral"}>
                          {product.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-neutral-600">
                        <span className="rounded-md bg-neutral-100 px-2 py-1 font-mono break-all">
                          {product.sku}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-1 font-mono break-all">
                          <Barcode className="h-3 w-3 shrink-0" />
                          {product.barcode || "No barcode"}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2.5">
                        <span className="text-xs text-content-muted">
                          Cost: {formatCurrency(product.costPrice)} · GST{" "}
                          {product.gstRate}%
                        </span>
                        <span className="text-base font-semibold text-content tabular-nums">
                          {formatCurrency(product.sellingPrice)}
                        </span>
                      </div>

                      <div className="mt-auto pt-4">
                        <div className="grid grid-cols-2 gap-2 border-t border-neutral-100 pt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setViewingProduct(product)}
                          >
                            View
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenEdit(product)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setConfirmTarget({ type: "status", product })
                            }
                          >
                            {product.isActive ? "Deactivate" : "Activate"}
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() =>
                              setConfirmTarget({ type: "delete", product })
                            }
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <Pagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  total={pagination.total}
                  onPageChange={setPage}
                  scopeId="products"
                  scrollKey={JSON.stringify([
                    search,
                    categoryFilter,
                    statusFilter,
                    sortOption,
                  ])}
                />
              </>
            )}
          </AnimatedCard>
        </div>

        {/* Mobile filter bottom sheet */}
        <AnimatePresence>
          {filtersOpen && (
            <>
              <motion.div
                key="filters-backdrop"
                className="fixed inset-0 z-40 bg-neutral-900/40 backdrop-blur-[2px] sm:hidden"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.18 }}
                onClick={() => setFiltersOpen(false)}
              />
              <motion.div
                key="filters-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Filters"
                className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-outline bg-surface px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-overlay sm:hidden"
                initial={reducedMotion ? false : { y: "100%" }}
                animate={{ y: 0 }}
                exit={reducedMotion ? undefined : { y: "100%" }}
                transition={{ duration: reducedMotion ? 0 : 0.24, ease: EASE }}
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-content">
                    Filters
                  </h2>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    aria-label="Close filters"
                    className="sm-icon-btn"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-neutral-700">
                      Category
                    </p>
                    {categorySelect}
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-neutral-700">
                      Status
                    </p>
                    {statusSelect}
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-neutral-700">
                      Sort by
                    </p>
                    {sortSelect}
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3">
                  <Button variant="outline" onClick={clearFilters}>
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </Button>
                  <Button onClick={() => setFiltersOpen(false)}>
                    Show results
                  </Button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <ProductFormModal
          isOpen={formOpen}
          onClose={() => setFormOpen(false)}
          onSubmit={handleSaveProduct}
          categories={categories}
          initialProduct={editingProduct}
          submitting={submitting}
        />

        <ProductDetailModal
          product={viewingProduct}
          onClose={() => setViewingProduct(null)}
        />

        <ConfirmDialog
          isOpen={Boolean(confirmTarget)}
          onClose={() => setConfirmTarget(null)}
          onConfirm={handleConfirmAction}
          loading={confirmLoading}
          title={
            confirmTarget?.type === "delete"
              ? "Delete Product"
              : confirmTarget?.product?.isActive
                ? "Deactivate Product"
                : "Activate Product"
          }
          message={
            confirmTarget?.type === "delete"
              ? `Delete "${confirmTarget?.product?.name}" permanently? You can also deactivate it to keep historical records.`
              : `${
                  confirmTarget?.product?.isActive ? "Deactivate" : "Activate"
                } product "${confirmTarget?.product?.name}"?`
          }
          confirmLabel={
            confirmTarget?.type === "delete"
              ? "Delete"
              : confirmTarget?.product?.isActive
                ? "Deactivate"
                : "Activate"
          }
          confirmVariant={
            confirmTarget?.type === "delete" ? "danger" : "primary"
          }
        />
      </PageTransition>
    </MotionConfig>
  );
};
