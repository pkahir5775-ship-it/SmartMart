import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Edit2, Eye, Plus, Power, Search, Trash2, UserRound } from "lucide-react";
import {
  createCustomer,
  deleteCustomer,
  getCustomers,
  setCustomerStatus,
  updateCustomer
} from "../../api/customers.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { Select } from "../../components/common/Select";
import { AnimatedCard } from "../../components/motion/AnimatedCard";
import { PageTransition } from "../../components/motion/PageTransition";
import { CustomerFormModal } from "../../components/customers/CustomerFormModal";
import { CustomerHistoryModal } from "../../components/customers/CustomerHistoryModal";
import { useDebounce } from "../../hooks/useDebounce";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const PAGE_LIMIT = 12;

export const CustomersPage = () => {
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0
  });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [historyCustomerId, setHistoryCustomerId] = useState(null);
  const [confirmCustomer, setConfirmCustomer] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const debouncedSearch = useDebounce(search, 300);
  const refreshCustomers = useCallback(
    () => setRefreshTick((current) => current + 1),
    [],
  );
  useDashboardSync(
    [
      DASHBOARD_EVENTS.CUSTOMERS_CHANGED,
      DASHBOARD_EVENTS.LOYALTY_CHANGED,
      DASHBOARD_EVENTS.SALES_CHANGED,
      DASHBOARD_EVENTS.SALES_RETURNS_CHANGED,
    ],
    refreshCustomers,
  );

  useEffect(() => {
    let active = true;
    getCustomers({
      search: debouncedSearch,
      status,
      page,
      limit: PAGE_LIMIT
    })
      .then((response) => {
        if (!active) return;
        setCustomers(response.data.customers || []);
        setPagination(
          response.data.pagination || {
            page: 1,
            totalPages: 1,
            total: 0
          }
        );
        setError("");
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Unable to load customers.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, status, page, refreshTick]);

  const handleSave = async (payload) => {
    setSubmitting(true);
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer._id, payload);
        setNotice(`Customer "${payload.name}" updated.`);
      } else {
        await createCustomer(payload);
        setNotice(`Customer "${payload.name}" created.`);
      }
      setFormOpen(false);
      setLoading(true);
      setRefreshTick((tick) => tick + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStatus = async () => {
    if (!confirmCustomer) return;
    setConfirmLoading(true);
    try {
      if (confirmCustomer.isActive) {
        await deleteCustomer(confirmCustomer._id);
        setNotice(
          `Customer "${confirmCustomer.name}" archived. Historical sales remain available.`
        );
      } else {
        await setCustomerStatus(confirmCustomer._id, true);
        setNotice(`Customer "${confirmCustomer.name}" reactivated.`);
      }
      setConfirmCustomer(null);
      setLoading(true);
      setRefreshTick((tick) => tick + 1);
    } catch (requestError) {
      setError(requestError.message || "Unable to update customer status.");
      setConfirmCustomer(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const openCreateForm = () => {
    setEditingCustomer(null);
    setFormOpen(true);
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <PageBanner
          title="Customers"
          subtitle="Manage customer profiles and view their saved purchase history."
          actions={
            <Button onClick={openCreateForm}>
              <Plus className="h-4 w-4" />
              Add Customer
            </Button>
          }
        />

        <AnimatePresence initial={false}>
          {notice && (
            <motion.div
              key="customer-notice"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              role="status"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="flex-1">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice("")}
                className="rounded px-2 py-1 text-xs font-semibold hover:bg-white"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatedCard>
          <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="group relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                  setLoading(true);
                }}
                maxLength={80}
                placeholder="Search customer name or mobile..."
                aria-label="Search customers by name or mobile"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>
            <div className="w-full sm:w-48">
              <Select
                aria-label="Filter customer status"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                  setLoading(true);
                }}
                options={[
                  { value: "active", label: "Active Customers" },
                  { value: "inactive", label: "Archived Customers" },
                  { value: "all", label: "All Customers" }
                ]}
              />
            </div>
          </div>

          {loading ? (
            <LoadingState label="Loading customers..." />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setLoading(true);
                setRefreshTick((tick) => tick + 1);
              }}
            />
          ) : customers.length === 0 ? (
            <EmptyState
              title="No customers found"
              description="Create a customer profile or adjust your search."
              action={
                <Button size="sm" onClick={openCreateForm}>
                  <Plus className="h-4 w-4" />
                  Add Customer
                </Button>
              }
            />
          ) : (
            <>
              <div className="no-scrollbar hidden overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:block">
                <table
                  className="w-full text-left text-sm"
                  data-pagination-content="customers"
                >
                  <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-3 py-3">Mobile</th>
                      <th className="px-3 py-3">Email</th>
                      <th className="px-3 py-3">Points</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((customer) => (
                      <tr key={customer._id} className="hover:bg-indigo-50/40">
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900">{customer.name}</p>
                          <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                            {customer.address || "No address"}
                          </p>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs text-slate-700">
                          {customer.mobile}
                        </td>
                        <td className="px-3 py-3.5 text-slate-600">
                          {customer.email || "—"}
                        </td>
                        <td className="px-3 py-3.5 font-medium text-amber-700">
                          {Number(customer.loyaltyPointsBalance) || 0}
                        </td>
                        <td className="px-3 py-3.5">
                          <Badge tone={customer.isActive ? "success" : "neutral"}>
                            {customer.isActive ? "Active" : "Archived"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <CustomerActions
                            customer={customer}
                            onHistory={() => setHistoryCustomerId(customer._id)}
                            onEdit={() => {
                              setEditingCustomer(customer);
                              setFormOpen(true);
                            }}
                            onStatus={() => setConfirmCustomer(customer)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                className="grid gap-3 sm:grid-cols-2 lg:hidden"
                data-pagination-content="customers"
              >
                {customers.map((customer) => (
                  <article
                    key={customer._id}
                    className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <UserRound className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-900">
                          {customer.name}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-600">
                          {customer.mobile}
                        </p>
                      </div>
                      <Badge tone={customer.isActive ? "success" : "neutral"}>
                        {customer.isActive ? "Active" : "Archived"}
                      </Badge>
                    </div>
                    <p className="mt-3 truncate text-xs text-slate-500">
                      {customer.email || customer.address || "No optional details"}
                    </p>
                    <p className="mt-2 text-xs font-medium text-amber-700">
                      {Number(customer.loyaltyPointsBalance) || 0} loyalty points
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setHistoryCustomerId(customer._id)}
                      >
                        History
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingCustomer(customer);
                          setFormOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmCustomer(customer)}
                      >
                        {customer.isActive ? "Delete" : "Restore"}
                      </Button>
                    </div>
                  </article>
                ))}
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <Pagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  total={pagination.total}
                  onPageChange={(nextPage) => {
                    setLoading(true);
                    setPage(nextPage);
                  }}
                  scopeId="customers"
                  scrollKey={JSON.stringify([search, status])}
                />
              </div>
            </>
          )}
        </AnimatedCard>
      </div>

      <CustomerFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSave}
        customer={editingCustomer}
        submitting={submitting}
      />
      <CustomerHistoryModal
        key={historyCustomerId || "closed"}
        customerId={historyCustomerId}
        onClose={() => setHistoryCustomerId(null)}
      />
      <ConfirmDialog
        isOpen={Boolean(confirmCustomer)}
        onClose={() => setConfirmCustomer(null)}
        onConfirm={handleConfirmStatus}
        loading={confirmLoading}
        title={confirmCustomer?.isActive ? "Delete customer profile?" : "Reactivate customer?"}
        message={
          confirmCustomer?.isActive
            ? `This archives ${confirmCustomer.name}. Completed sales and invoices remain linked to the profile, and the mobile number stays reserved to prevent duplicates.`
            : `Reactivate ${confirmCustomer?.name} so staff can select this profile at checkout?`
        }
        confirmLabel={confirmCustomer?.isActive ? "Archive profile" : "Reactivate"}
        confirmVariant={confirmCustomer?.isActive ? "danger" : "primary"}
      />
    </PageTransition>
  );
};

const CustomerActions = ({ customer, onHistory, onEdit, onStatus }) => (
  <div className="inline-flex items-center gap-1">
    <button
      type="button"
      onClick={onHistory}
      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
      aria-label={`View purchase history for ${customer.name}`}
      title="Purchase history"
    >
      <Eye className="h-4 w-4" />
    </button>
    <button
      type="button"
      onClick={onEdit}
      className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
      aria-label={`Edit ${customer.name}`}
      title="Edit customer"
    >
      <Edit2 className="h-4 w-4" />
    </button>
    <button
      type="button"
      onClick={onStatus}
      className={`rounded-lg p-2 ${
        customer.isActive
          ? "text-rose-500 hover:bg-rose-50"
          : "text-emerald-600 hover:bg-emerald-50"
      }`}
      aria-label={customer.isActive ? `Delete ${customer.name}` : `Reactivate ${customer.name}`}
      title={customer.isActive ? "Archive customer" : "Reactivate customer"}
    >
      {customer.isActive ? (
        <Trash2 className="h-4 w-4" />
      ) : (
        <Power className="h-4 w-4" />
      )}
    </button>
  </div>
);
