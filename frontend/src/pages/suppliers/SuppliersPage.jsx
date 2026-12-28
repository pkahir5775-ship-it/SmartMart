import { useCallback, useEffect, useState } from "react";
import {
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
import { LoadingState, TableSkeleton } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { NoticeBanner } from "../../components/common/NoticeBanner";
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

        <NoticeBanner
          message={notice}
          tone="success"
          onDismiss={() => setNotice("")}
        />

        <AnimatedCard>
          {/* Filter Bar */}
          <div className="sm-filter-bar mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="group relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search supplier name, email, phone, GSTIN..."
                className="sm-input pl-10"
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
            <>
              <div className="hidden lg:block">
                <TableSkeleton rows={6} columns={7} />
              </div>
              <div className="lg:hidden">
                <LoadingState label="Loading suppliers..." />
              </div>
            </>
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
              <div className="sm-table-wrap hidden lg:block">
                <table
                  className="sm-table"
                  data-pagination-content="suppliers"
                >
                  <thead>
                    <tr>
                      <th className="pl-5">Supplier</th>
                      <th>Contact Person</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>GSTIN</th>
                      <th className="text-center">Status</th>
                      <th className="pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suppliers.map((sup) => (
                      <tr key={sup._id}>
                        <td className="pl-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
                              <Truck className="h-[18px] w-[18px]" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-content">
                                {sup.name}
                              </p>
                              <p className="mt-0.5 text-xs text-content-muted">
                                {sup.companyName || sup.city || "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="font-medium text-neutral-700">
                          {sup.contactPerson}
                        </td>
                        <td className="text-neutral-600">
                          {sup.email}
                        </td>
                        <td className="font-mono text-xs whitespace-nowrap text-neutral-700">
                          {sup.phone}
                        </td>
                        <td>
                          {sup.gstin ? (
                            <span className="rounded-md bg-neutral-100 px-2 py-1 font-mono text-xs text-neutral-700 ring-1 ring-inset ring-outline">
                              {sup.gstin}
                            </span>
                          ) : (
                            <span className="text-neutral-400">—</span>
                          )}
                        </td>
                        <td className="text-center">
                          <Badge tone={sup.isActive ? "success" : "neutral"}>
                            {sup.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="pr-5 text-right">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setHistorySupplierId(sup._id)}
                              className="sm-icon-btn"
                              title="View details & purchase history"
                              aria-label="View details and purchase history"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSupplier(sup);
                                setFormOpen(true);
                              }}
                              className="sm-icon-btn hover:bg-primary-50 hover:text-primary-700"
                              title="Edit supplier"
                              aria-label="Edit supplier"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmSupplier(sup)}
                              className="sm-icon-btn hover:bg-warning-50 hover:text-warning-700"
                              title={sup.isActive ? "Deactivate" : "Reactivate"}
                              aria-label={
                                sup.isActive
                                  ? "Deactivate supplier"
                                  : "Reactivate supplier"
                              }
                            >
                              <Power className="h-4 w-4" />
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
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden"
                data-pagination-content="suppliers"
              >
                {suppliers.map((sup) => (
                  <div
                    key={sup._id}
                    className="sm-mobile-card flex min-w-0 flex-col"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700 ring-1 ring-primary-100">
                          <Truck className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-content">
                            {sup.name}
                          </p>
                          <p className="truncate text-xs text-content-muted">
                            {sup.contactPerson}
                          </p>
                        </div>
                      </div>
                      <Badge tone={sup.isActive ? "success" : "neutral"}>
                        {sup.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 space-y-1 rounded-control bg-surface-muted px-3 py-2.5 text-xs text-neutral-600">
                      <p className="break-all">{sup.email}</p>
                      <p className="font-mono">{sup.phone}</p>
                      {sup.gstin && (
                        <p className="font-mono break-all">
                          GSTIN: {sup.gstin}
                        </p>
                      )}
                    </div>
                    <div className="mt-auto pt-3">
                      <div className="grid grid-cols-3 gap-1.5 border-t border-neutral-100 pt-3 sm:gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="px-2 text-[11px] sm:px-3 sm:text-xs"
                          onClick={() => setHistorySupplierId(sup._id)}
                        >
                          History
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="px-2 text-[11px] sm:px-3 sm:text-xs"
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
                          className="px-1.5 text-[11px] sm:px-3 sm:text-xs"
                          onClick={() => setConfirmSupplier(sup)}
                        >
                          {sup.isActive ? "Deactivate" : "Activate"}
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
                scopeId="suppliers"
                scrollKey={JSON.stringify([search, statusFilter])}
              />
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
