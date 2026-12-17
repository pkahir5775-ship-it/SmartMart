import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  CheckCircle2,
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
import { LoadingState } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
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

const iconBtn =
  "inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors focus:outline-none focus-visible:ring-2";

// Sticky table header cell: solid background, sits above scrolling rows.
// The inset shadow replaces the bottom border, which doesn't follow
// sticky cells under border-collapse.
const stickyTh =
  "sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_var(--color-slate-200)]";

export const CategoriesPage = () => {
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
          </AnimatePresence>

          <AnimatedCard>
            {/* Filter Bar */}
            <div className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
              <div className="group relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search categories..."
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none"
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
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="mb-4 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-indigo-50 py-1 pr-1 pl-3 text-xs font-medium text-indigo-700 ring-1 ring-indigo-100 ring-inset">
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
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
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
                      className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {loading ? (
              <LoadingState label="Loading categories..." />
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
                <div className="no-scrollbar hidden max-h-[70vh] overflow-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs md:block">
                  <table
                    className="w-full text-left text-sm"
                    data-pagination-content="categories"
                  >
                    <thead>
                      <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className={`${stickyTh} py-3 pr-4 pl-5`}>
                          Category
                        </th>
                        <th className={`${stickyTh} px-4 py-3`}>Description</th>
                        <th className={`${stickyTh} px-4 py-3 text-center`}>
                          Products
                        </th>
                        <th className={`${stickyTh} px-4 py-3 text-center`}>
                          Status
                        </th>
                        <th className={`${stickyTh} py-3 pr-5 pl-4 text-right`}>
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categories.map((cat, idx) => (
                        <motion.tr
                          key={cat._id}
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
                              {cat.imageUrl ? (
                                <img
                                  src={cat.imageUrl}
                                  alt={cat.name}
                                  className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                                />
                              ) : (
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ring-1 ring-slate-200 ring-inset">
                                  <FolderTree className="h-[18px] w-[18px]" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">
                                  {cat.name}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                  {cat.slug}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="max-w-xs truncate px-4 py-3.5 text-slate-600">
                            {cat.description || "—"}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <span className="inline-flex min-w-[2.25rem] justify-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
                              {cat.productCount ?? 0}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <Badge tone={cat.isActive ? "success" : "neutral"}>
                              {cat.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </td>
                          <td className="py-3.5 pr-5 pl-4 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() => setViewingCategory(cat)}
                                className={`${iconBtn} hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-indigo-500`}
                                title="View details"
                                aria-label="View details"
                              >
                                <Eye className="h-4 w-4" />
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() => handleOpenEdit(cat)}
                                className={`${iconBtn} hover:bg-indigo-50 hover:text-indigo-600 focus-visible:ring-indigo-500`}
                                title="Edit category"
                                aria-label="Edit category"
                              >
                                <Edit2 className="h-4 w-4" />
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() =>
                                  setConfirmTarget({
                                    type: "status",
                                    category: cat,
                                  })
                                }
                                className={`${iconBtn} hover:bg-amber-50 hover:text-amber-600 focus-visible:ring-amber-500`}
                                title={cat.isActive ? "Deactivate" : "Activate"}
                                aria-label={
                                  cat.isActive
                                    ? "Deactivate category"
                                    : "Activate category"
                                }
                              >
                                <Power className="h-4 w-4" />
                              </motion.button>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.9 }}
                                onClick={() =>
                                  setConfirmTarget({
                                    type: "delete",
                                    category: cat,
                                  })
                                }
                                className={`${iconBtn} hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-rose-500`}
                                title="Delete category"
                                aria-label="Delete category"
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

                {/* Mobile Cards */}
                <div
                  className="space-y-3 md:hidden"
                  data-pagination-content="categories"
                >
                  {categories.map((cat, idx) => (
                    <motion.div
                      key={cat._id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: 0.03 * Math.min(idx, 8),
                        ease: "easeOut",
                      }}
                      className="min-w-0 rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 ring-inset">
                            <FolderTree className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold break-words text-slate-900">
                              {cat.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {cat.productCount ?? 0} product(s)
                            </p>
                          </div>
                        </div>
                        <Badge tone={cat.isActive ? "success" : "neutral"}>
                          {cat.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      {cat.description && (
                        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2.5 text-sm leading-relaxed break-words text-slate-600">
                          {cat.description}
                        </p>
                      )}
                      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:flex sm:flex-wrap sm:justify-end">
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
                    </motion.div>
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
