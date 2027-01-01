import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  Edit2,
  Eye,
  FolderTree,
  Plus,
  Power,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  createCategory,
  deleteCategory,
  getCategories,
  toggleCategoryStatus,
  updateCategory,
} from "../../api/category.api";
import { useDebounce } from "../../hooks/useDebounce";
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
import { Pagination } from "../../components/common/Pagination";
import { CategoryFormModal } from "../../components/categories/CategoryFormModal";
import { CategoryDetailModal } from "../../components/categories/CategoryDetailModal";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "true", label: "Active Only" },
  { value: "false", label: "Inactive Only" },
];

export const CategoriesPage = () => {
  const reducedMotion = useReducedMotion();
  const [refreshKey, setRefreshKey] = useState(0);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [viewingCategory, setViewingCategory] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null); // { type: 'delete' | 'status', category }
  const [confirmLoading, setConfirmLoading] = useState(false);

  const debouncedSearch = useDebounce(search, 300);
  const refreshCategories = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.CATEGORIES_CHANGED, DASHBOARD_EVENTS.PRODUCTS_CHANGED],
    refreshCategories,
  );

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getCategories({
        search: debouncedSearch,
        isActive: statusFilter,
        page,
        limit: 12,
      });
      const nextCategories = response.data.categories || [];
      setCategories(nextCategories);
      setViewingCategory((current) =>
        current
          ? nextCategories.find((category) => category._id === current._id) || current
          : current,
      );
      setPagination(
        response.data.pagination || { page: 1, totalPages: 1, total: 0 },
      );
    } catch (err) {
      setError(err.message || "Unable to load categories.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page]);

  useEffect(() => {
    let active = true;
    getCategories({
      search: debouncedSearch,
      isActive: statusFilter,
      page,
      limit: 12,
    })
      .then((response) => {
        if (!active) return;
        const nextCategories = response.data.categories || [];
        setCategories(nextCategories);
        setViewingCategory((current) =>
          current
            ? nextCategories.find((category) => category._id === current._id) || current
            : current,
        );
        setPagination(
          response.data.pagination || { page: 1, totalPages: 1, total: 0 },
        );
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load categories.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter, page, refreshKey]);

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (category) => {
    setEditingCategory(category);
    setFormOpen(true);
  };

  const handleSaveCategory = async (payload) => {
    setSubmitting(true);
    try {
      if (editingCategory) {
        await updateCategory(editingCategory._id, payload);
        setNotice(`Category "${payload.name}" updated.`);
      } else {
        await createCategory(payload);
        setNotice(`Category "${payload.name}" created.`);
      }
      setFormOpen(false);
      await loadCategories();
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
        await deleteCategory(confirmTarget.category._id);
        setNotice(`Category "${confirmTarget.category.name}" deleted.`);
      } else {
        const nextActive = !confirmTarget.category.isActive;
        await toggleCategoryStatus(confirmTarget.category._id, nextActive);
        setNotice(
          `Category "${confirmTarget.category.name}" ${
            nextActive ? "activated" : "deactivated"
          }.`,
        );
      }
      setConfirmTarget(null);
      await loadCategories();
    } catch (err) {
      setError(err.message || "Action failed.");
      setConfirmTarget(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title="Categories"
            subtitle="Organize your store catalog into clear product categories."
            actions={
              <Button onClick={handleOpenAdd}>
                <Plus className="h-4 w-4" />
                Add Category
              </Button>
            }
          />

          <NoticeBanner
            message={notice}
            tone="success"
            onDismiss={() => setNotice("")}
          />

          <AnimatedCard>
            {/* Filter Bar */}
            <div className="sm-filter-bar mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
              <div className="group relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search categories..."
                  className="sm-input pl-10"
                />
              </div>

              <div className="min-w-0">
                <Select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  options={STATUS_OPTIONS}
                />
              </div>
            </div>

            {/* Active filter chip */}
            <AnimatePresence initial={false}>
              {statusFilter !== "all" && (
                <motion.div
                  key="status-chip"
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                  className="mb-4 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary-50 py-1 pr-1 pl-3 text-xs font-medium text-primary-700 ring-1 ring-primary-100 ring-inset">
                      <span className="truncate">
                        {STATUS_OPTIONS.find((o) => o.value === statusFilter)
                          ?.label || "Status"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("all");
                          setPage(1);
                        }}
                        aria-label="Remove status filter"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-primary-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter("all");
                        setPage(1);
                      }}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {loading ? (
              <>
                <div className="hidden lg:block">
                  <TableSkeleton rows={6} columns={5} />
                </div>
                <div className="lg:hidden">
                  <LoadingState label="Loading categories..." />
                </div>
              </>
            ) : error ? (
              <ErrorState message={error} onRetry={loadCategories} />
            ) : categories.length === 0 ? (
              <EmptyState
                title="No categories found"
                description="Create your first category or adjust your search filter."
                action={
                  <Button size="sm" onClick={handleOpenAdd}>
                    <Plus className="h-4 w-4" />
                    Add Category
                  </Button>
                }
              />
            ) : (
              <>
                {/* Desktop Table (scroll container for the sticky header) */}
                <div className="sm-table-wrap hidden max-h-[70vh] overflow-auto lg:block">
                  <table
                    className="sm-table sm-table-sticky"
                    data-pagination-content="categories"
                  >
                    <thead>
                      <tr>
                        <th className="pl-5">Category</th>
                        <th>Description</th>
                        <th className="text-center">Products</th>
                        <th className="text-center">Status</th>
                        <th className="pr-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((cat) => (
                        <tr key={cat._id}>
                          <td className="pl-5">
                            <div className="flex items-center gap-3">
                              {cat.imageUrl ? (
                                <img
                                  src={cat.imageUrl}
                                  alt={cat.name}
                                  className="h-10 w-10 shrink-0 rounded-control object-cover ring-1 ring-outline"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-surface-muted text-neutral-500 ring-1 ring-outline ring-inset">
                                  <FolderTree className="h-[18px] w-[18px]" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-content">
                                  {cat.name}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-content-muted">
                                  {cat.slug}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="max-w-xs truncate text-neutral-600">
                            {cat.description || "—"}
                          </td>
                          <td className="text-center">
                            <span className="inline-flex min-w-[2.25rem] justify-center rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold text-neutral-700 tabular-nums">
                              {cat.productCount ?? 0}
                            </span>
                          </td>
                          <td className="text-center">
                            <Badge tone={cat.isActive ? "success" : "neutral"}>
                              {cat.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </td>
                          <td className="pr-5 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => setViewingCategory(cat)}
                                className="sm-icon-btn"
                                title="View details"
                                aria-label="View details"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(cat)}
                                className="sm-icon-btn hover:bg-primary-50 hover:text-primary-700"
                                title="Edit category"
                                aria-label="Edit category"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmTarget({
                                    type: "status",
                                    category: cat,
                                  })
                                }
                                className="sm-icon-btn hover:bg-warning-50 hover:text-warning-700"
                                title={cat.isActive ? "Deactivate" : "Activate"}
                                aria-label={
                                  cat.isActive
                                    ? "Deactivate category"
                                    : "Activate category"
                                }
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmTarget({
                                    type: "delete",
                                    category: cat,
                                  })
                                }
                                className="sm-icon-btn hover:bg-danger-50 hover:text-danger-700"
                                title="Delete category"
                                aria-label="Delete category"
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
                  data-pagination-content="categories"
                >
                  {categories.map((cat) => (
                    <div
                      key={cat._id}
                      className="sm-mobile-card flex min-w-0 flex-col"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700 ring-1 ring-primary-100 ring-inset">
                            <FolderTree className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold break-words text-content">
                              {cat.name}
                            </p>
                            <p className="text-xs text-content-muted">
                              {cat.productCount ?? 0} product(s)
                            </p>
                          </div>
                        </div>
                        <Badge tone={cat.isActive ? "success" : "neutral"}>
                          {cat.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      {cat.description && (
                        <p className="mt-3 rounded-control bg-surface-muted px-3 py-2.5 text-sm leading-relaxed break-words text-neutral-600">
                          {cat.description}
                        </p>
                      )}
                      <div className="mt-auto pt-4">
                        <div className="grid grid-cols-2 gap-2 border-t border-neutral-100 pt-3">
                          <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setViewingCategory(cat)}
                        >
                          View
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenEdit(cat)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirmTarget({ type: "status", category: cat })
                          }
                        >
                          {cat.isActive ? "Deactivate" : "Activate"}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            setConfirmTarget({ type: "delete", category: cat })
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
                  scopeId="categories"
                  scrollKey={JSON.stringify([search, statusFilter])}
                />
              </>
            )}
          </AnimatedCard>
        </div>

        <CategoryFormModal
          isOpen={formOpen}
          onClose={() => setFormOpen(false)}
          onSubmit={handleSaveCategory}
          initialCategory={editingCategory}
          submitting={submitting}
        />

        <CategoryDetailModal
          category={viewingCategory}
          onClose={() => setViewingCategory(null)}
        />

        <ConfirmDialog
          isOpen={Boolean(confirmTarget)}
          onClose={() => setConfirmTarget(null)}
          onConfirm={handleConfirmAction}
          loading={confirmLoading}
          title={
            confirmTarget?.type === "delete"
              ? "Delete Category"
              : confirmTarget?.category?.isActive
                ? "Deactivate Category"
                : "Activate Category"
          }
          message={
            confirmTarget?.type === "delete"
              ? `Permanently delete "${confirmTarget?.category?.name}"? Categories with linked products must be deactivated instead.`
              : `${
                  confirmTarget?.category?.isActive ? "Deactivate" : "Activate"
                } category "${confirmTarget?.category?.name}"?`
          }
          confirmLabel={
            confirmTarget?.type === "delete"
              ? "Delete"
              : confirmTarget?.category?.isActive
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
