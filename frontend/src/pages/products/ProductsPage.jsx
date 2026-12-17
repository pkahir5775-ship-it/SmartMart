import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  Barcode,
  CheckCircle2,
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
import { LoadingState } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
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

  const iconBtn =
    "inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors focus:outline-none focus-visible:ring-2";

  // Sticky table header cell: solid background, sits above scrolling rows.
  // The inset shadow replaces the bottom border, which doesn't follow
  // sticky cells under border-collapse.
  const stickyTh =
    "sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_var(--color-slate-200)]";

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

          <AnimatePresence initial={false}>
            {notice && (
              <motion.div
                key="notice"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  <span className="font-medium break-words">{notice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice("")}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 active:scale-95"
                >
                  Dismiss
                </button>
              </motion.div>
            )}
            {cleanupWarning && (
              <motion.div
                key="cleanup-warning"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
                role="alert"
              >
                <span className="min-w-0 py-1.5 font-medium break-words">
                  {cleanupWarning}
                </span>
                <button
                  type="button"
                  onClick={() => setCleanupWarning("")}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 active:scale-95"
                >
                  Dismiss
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatedCard>
            {/* Mobile: search + Filters button (opens bottom sheet) */}
            <div className="mb-5 space-y-3 sm:hidden">
              <div className="flex gap-2">
                <div className="group relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search name, SKU, barcode"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none"
                  />
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setFiltersOpen(true)}
                  aria-haspopup="dialog"
                  className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
                      {activeFilterCount}
                    </span>
                  )}
                </motion.button>
              </div>
            </div>

            {/* Tablet & desktop: always-visible filter bar */}
            <div className="mb-5 hidden grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid lg:grid-cols-12">
              <div className="group relative sm:col-span-3 lg:col-span-5">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by product name, SKU, or barcode..."
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none"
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
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="-mt-2 mb-5 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {activeChips.map((chip) => (
                      <span
                        key={chip.key}
                        className="inline-flex max-w-full items-center gap-1 rounded-full bg-indigo-50 py-1 pr-1 pl-3 text-xs font-medium text-indigo-700 ring-1 ring-indigo-100 ring-inset"
                      >
                        <span className="truncate">{chip.label}</span>
                        <button
                          type="button"
                          onClick={chip.onRemove}
                          aria-label={`Remove filter ${chip.label}`}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset all
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {loading ? (
              <LoadingState label="Loading products..." />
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
                <div className="no-scrollbar hidden max-h-[70vh] overflow-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:block">
                  <table
                    className="w-full text-left text-sm"
                    data-pagination-content="products"
                  >
                    <thead>
                      <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className={`${stickyTh} py-3 pr-4 pl-5`}>
                          Product
                        </th>
                        <th className={`${stickyTh} px-3 py-3`}>SKU</th>
                        <th className={`${stickyTh} px-3 py-3`}>Barcode</th>
                        <th className={`${stickyTh} px-3 py-3`}>Category</th>
                        <th className={`${stickyTh} px-3 py-3 text-right`}>
                          Cost
                        </th>
                        <th className={`${stickyTh} px-3 py-3 text-right`}>
                          Selling
                        </th>
                        <th className={`${stickyTh} px-3 py-3 text-center`}>
                          GST
                        </th>
                        <th className={`${stickyTh} px-3 py-3 text-center`}>
                          Status
                        </th>
                        <th className={`${stickyTh} py-3 pr-5 pl-3 text-right`}>
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products.map((product, idx) => (
                        <motion.tr
                          key={product._id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.22,
                            delay: 0.03 * Math.min(idx, 8),
                            ease: "easeOut",
                          }}
                          className="group transition-colors duration-150 hover:bg-slate-50"
                        >
                          <td className="py-3.5 pr-4 pl-5">
                            <div className="flex items-center gap-3">
                              <SafeProductImage
                                src={product.imageUrl}
                                alt={product.name}
                                className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                                fallbackClassName="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ring-1 ring-slate-200 ring-inset"
                                iconClassName="h-[18px] w-[18px]"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">
                                  {product.name}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {product.brand || product.unit}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs whitespace-nowrap text-slate-700">
                              {product.sku}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 font-mono text-xs text-slate-500">
                            {product.barcode || "—"}
                          </td>
                          <td className="px-3 py-3.5 text-slate-600">
                            {product.categoryId?.name || "—"}
                          </td>
                          <td className="px-3 py-3.5 text-right whitespace-nowrap text-slate-500 tabular-nums">
                            {formatCurrency(product.costPrice)}
                          </td>
                          <td className="px-3 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                            {formatCurrency(product.sellingPrice)}
                          </td>
                          <td className="px-3 py-3.5 text-center">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                              {product.gstRate}%
                            </span>
                          </td>
                          <td className="px-3 py-3.5 text-center">
                            <Badge
                              tone={product.isActive ? "success" : "neutral"}
                            >
                              {product.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </td>
                          <td className="py-3.5 pr-5 pl-3 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() => setViewingProduct(product)}
                                className={`${iconBtn} hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-indigo-500`}
                                title="View product"
                                aria-label="View product"
                              >
                                <Eye className="h-4 w-4" />
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() => handleOpenEdit(product)}
                                className={`${iconBtn} hover:bg-indigo-50 hover:text-indigo-600 focus-visible:ring-indigo-500`}
                                title="Edit product"
                                aria-label="Edit product"
                              >
                                <Edit2 className="h-4 w-4" />
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() =>
                                  setConfirmTarget({ type: "status", product })
                                }
                                className={`${iconBtn} hover:bg-amber-50 hover:text-amber-600 focus-visible:ring-amber-500`}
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
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() =>
                                  setConfirmTarget({ type: "delete", product })
                                }
                                className={`${iconBtn} hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-rose-500`}
                                title="Delete product"
                                aria-label="Delete product"
                              >
                                <Trash2 className="h-4 w-4" />
                              </motion.button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Cards */}
                <div
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:hidden"
                  data-pagination-content="products"
                >
                  {products.map((product, idx) => (
                    <motion.div
                      key={product._id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: 0.03 * Math.min(idx, 8),
                        ease: "easeOut",
                      }}
                      className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <SafeProductImage
                            src={product.imageUrl}
                            alt={product.name}
                            className="h-14 w-14 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                            fallbackClassName="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ring-1 ring-slate-200 ring-inset"
                            iconClassName="h-5 w-5"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {product.name}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {product.categoryId?.name || "Uncategorized"}
                            </p>
                          </div>
                        </div>
                        <Badge tone={product.isActive ? "success" : "neutral"}>
                          {product.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                        <span className="rounded-md bg-slate-100 px-2 py-1 font-mono break-all">
                          {product.sku}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 font-mono break-all">
                          <Barcode className="h-3 w-3 shrink-0" />
                          {product.barcode || "No barcode"}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
                        <span className="text-xs text-slate-500">
                          Cost: {formatCurrency(product.costPrice)} • GST{" "}
                          {product.gstRate}%
                        </span>
                        <span className="text-lg font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(product.sellingPrice)}
                        </span>
                      </div>

                      <div className="mt-auto pt-4">
                        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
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
                    </motion.div>
                  ))}
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4">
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
                </div>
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
                className="fixed inset-0 z-40 bg-slate-900/40 sm:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setFiltersOpen(false)}
              />
              <motion.div
                key="filters-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Filters"
                className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:hidden"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ duration: 0.28, ease: EASE }}
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200" />
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    Filters
                  </h2>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    aria-label="Close filters"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="mb-1.5 text-sm font-medium text-slate-700">
                      Category
                    </p>
                    {categorySelect}
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm font-medium text-slate-700">
                      Status
                    </p>
                    {statusSelect}
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm font-medium text-slate-700">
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
