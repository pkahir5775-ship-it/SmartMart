import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircle2,
  Edit2,
  Eye,
  Plus,
  Power,
  Search,
  Truck,
} from "lucide-react";
import {
  createSupplier,
  getSuppliers,
  toggleSupplierStatus,
  updateSupplier,
} from "../../api/supplier.api";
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
import { SupplierFormModal } from "../../components/suppliers/SupplierFormModal";
import { SupplierHistoryModal } from "../../components/suppliers/SupplierHistoryModal";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

export const SuppliersPage = () => {
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [historySupplierId, setHistorySupplierId] = useState(null);
  const [confirmSupplier, setConfirmSupplier] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const debouncedSearch = useDebounce(search, 300);
  const refreshSuppliers = useCallback(
    () => setRefreshTick((current) => current + 1),
    [],
  );
  useDashboardSync([DASHBOARD_EVENTS.SUPPLIERS_CHANGED], refreshSuppliers);

  useEffect(() => {
    let active = true;
    getSuppliers({
      search: debouncedSearch,
      isActive: statusFilter,
      page,
      limit: 12,
    })
      .then((res) => {
        if (!active) return;
        setSuppliers(res.data.suppliers || []);
        setPagination(
          res.data.pagination || { page: 1, totalPages: 1, total: 0 },
        );
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load suppliers.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter, page, refreshTick]);

  const handleSaveSupplier = async (payload) => {
    setSubmitting(true);
    try {
      if (editingSupplier) {
        await updateSupplier(editingSupplier._id, payload);
        setNotice(`Supplier "${payload.name}" updated.`);
      } else {
        await createSupplier(payload);
        setNotice(`Supplier "${payload.name}" created.`);
      }
      setFormOpen(false);
      setRefreshTick((t) => t + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStatus = async () => {
    if (!confirmSupplier) return;
    setConfirmLoading(true);
    try {
      const nextActive = !confirmSupplier.isActive;
      await toggleSupplierStatus(confirmSupplier._id, nextActive);
      setNotice(
        `Supplier "${confirmSupplier.name}" ${
          nextActive ? "reactivated" : "deactivated"
        }.`,
      );
      setConfirmSupplier(null);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err.message || "Failed to update supplier status.");
      setConfirmSupplier(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <PageBanner
          title="Suppliers"
          subtitle="Manage vendors, GSTIN records, contact details, and purchase history."
          actions={
            <Button
              onClick={() => {
                setEditingSupplier(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Supplier
            </Button>
          }
        />

        <AnimatePresence initial={false}>
          {notice && (
            <motion.div
              key="notice"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 text-sm text-emerald-800 shadow-sm shadow-emerald-500/10"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-md shadow-emerald-500/30">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <span className="font-medium break-words">{notice}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice("")}
                className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-all hover:bg-white hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 active:scale-95"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatedCard>
          {/* Filter Bar */}
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="group relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search supplier name, email, phone, GSTIN..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 shadow-sm transition-all duration-200 placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:shadow-md focus:shadow-indigo-500/10 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            <div className="w-full sm:w-48">
              <Select
                aria-label="Filter supplier status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "true", label: "Active Only" },
                  { value: "false", label: "Inactive Only" },
                ]}
              />
            </div>
          </div>

          {loading ? (
            <LoadingState label="Loading suppliers..." />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => setRefreshTick((t) => t + 1)}
            />
          ) : suppliers.length === 0 ? (
            <EmptyState
              title="No suppliers found"
              description="Add your first vendor or clear your search filter."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingSupplier(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add Supplier
                </Button>
              }
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:block">
                <table
                  className="w-full text-left text-sm"
                  data-pagination-content="suppliers"
                >
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                      <th className="py-3.5 pr-4 pl-5">Supplier</th>
                      <th className="px-3 py-3.5">Contact Person</th>
                      <th className="px-3 py-3.5">Email</th>
                      <th className="px-3 py-3.5">Phone</th>
                      <th className="px-3 py-3.5">GSTIN</th>
                      <th className="px-3 py-3.5 text-center">Status</th>
                      <th className="py-3.5 pr-5 pl-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {suppliers.map((sup, idx) => (
                      <motion.tr
                        key={sup._id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.25,
                          delay: 0.035 * idx,
                          ease: "easeOut",
                        }}
                        className="group transition-colors duration-200 hover:bg-indigo-50/40"
                      >
                        <td className="py-4 pr-4 pl-5">
                          <div className="flex items-center gap-3.5">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600 ring-1 ring-inset ring-indigo-100 transition-all duration-300 group-hover:scale-110 group-hover:from-indigo-600 group-hover:to-violet-600 group-hover:text-white group-hover:shadow-md group-hover:shadow-indigo-500/30">
                              <Truck className="h-[18px] w-[18px]" />
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900 transition-colors group-hover:text-indigo-700">
                                {sup.name}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-400">
                                {sup.companyName || sup.city || "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-4 font-medium text-slate-700">
                          {sup.contactPerson}
                        </td>
                        <td className="px-3 py-4 text-slate-600">
                          {sup.email}
                        </td>
                        <td className="px-3 py-4 font-mono text-xs whitespace-nowrap text-slate-700">
                          {sup.phone}
                        </td>
                        <td className="px-3 py-4">
                          {sup.gstin ? (
                            <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700 ring-1 ring-inset ring-slate-200/70 transition-colors group-hover:bg-white">
                              {sup.gstin}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-4 text-center">
                          <Badge tone={sup.isActive ? "success" : "neutral"}>
                            {sup.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-4 pr-5 pl-3 text-right">
                          <div className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/70 bg-white p-1 shadow-sm transition-shadow group-hover:shadow-md">
                            <motion.button
                              type="button"
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.88 }}
                              onClick={() => setHistorySupplierId(sup._id)}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              title="View details & purchase history"
                              aria-label="View details and purchase history"
                            >
                              <Eye className="h-4 w-4" />
                            </motion.button>
                            <motion.button
                              type="button"
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.88 }}
                              onClick={() => {
                                setEditingSupplier(sup);
                                setFormOpen(true);
                              }}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-indigo-50 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              title="Edit supplier"
                              aria-label="Edit supplier"
                            >
                              <Edit2 className="h-4 w-4" />
                            </motion.button>
                            <motion.button
                              type="button"
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.88 }}
                              onClick={() => setConfirmSupplier(sup)}
                              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-amber-50 hover:text-amber-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                              title={sup.isActive ? "Deactivate" : "Reactivate"}
                              aria-label={
                                sup.isActive
                                  ? "Deactivate supplier"
                                  : "Reactivate supplier"
                              }
                            >
                              <Power className="h-4 w-4" />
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
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:hidden"
                data-pagination-content="suppliers"
              >
                {suppliers.map((sup, idx) => (
                  <motion.div
                    key={sup._id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{
                      duration: 0.25,
                      delay: 0.035 * idx,
                      ease: "easeOut",
                    }}
                    className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-lg hover:shadow-indigo-500/10"
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-400"
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25">
                          <Truck className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {sup.name}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {sup.contactPerson}
                          </p>
                        </div>
                      </div>
                      <Badge tone={sup.isActive ? "success" : "neutral"}>
                        {sup.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 space-y-1.5 rounded-xl bg-gradient-to-r from-slate-50 to-indigo-50/70 px-3 py-2.5 text-xs text-slate-600">
                      <p className="break-all">{sup.email}</p>
                      <p className="font-mono">{sup.phone}</p>
                      {sup.gstin && (
                        <p className="font-mono break-all">
                          GSTIN: {sup.gstin}
                        </p>
                      )}
                    </div>
                    <div className="mt-auto pt-4">
                      <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setHistorySupplierId(sup._id)}
                        >
                          History
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingSupplier(sup);
                            setFormOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmSupplier(sup)}
                        >
                          {sup.isActive ? "Deactivate" : "Activate"}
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
                  scopeId="suppliers"
                  scrollKey={JSON.stringify([search, statusFilter])}
                />
              </div>
            </>
          )}
        </AnimatedCard>
      </div>

      <SupplierFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSaveSupplier}
        initialSupplier={editingSupplier}
        submitting={submitting}
      />

      <SupplierHistoryModal
        supplierId={historySupplierId}
        onClose={() => setHistorySupplierId(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmSupplier)}
        onClose={() => setConfirmSupplier(null)}
        onConfirm={handleConfirmStatus}
        loading={confirmLoading}
        title={
          confirmSupplier?.isActive
            ? "Deactivate Supplier"
            : "Reactivate Supplier"
        }
        message={`${
          confirmSupplier?.isActive ? "Deactivate" : "Reactivate"
        } supplier "${confirmSupplier?.name}"?`}
        confirmLabel={confirmSupplier?.isActive ? "Deactivate" : "Reactivate"}
        confirmVariant="primary"
      />
    </PageTransition>
  );
};
