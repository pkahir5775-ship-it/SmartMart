import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  CheckCircle2,
  Clock3,
  Power,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import {
  approveEmployee,
  disableEmployee,
  enableEmployee,
  getEmployees,
  rejectEmployee,
} from "../../api/employee.api";
import { useDebounce } from "../../hooks/useDebounce";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";
import { PageTransition } from "../../components/motion/PageTransition";
import { AnimatedCard } from "../../components/motion/AnimatedCard";
import { PageBanner } from "../../components/common/PageHeader";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Input } from "../../components/common/Input";
import { Select } from "../../components/common/Select";
import { LoadingState } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { Pagination } from "../../components/common/Pagination";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "Pending", label: "Pending" },
  { value: "Active", label: "Active" },
  { value: "Disabled", label: "Disabled" },
  { value: "Rejected", label: "Rejected" },
];

const ROLE_OPTIONS = [
  { value: "all", label: "All roles" },
  { value: "Cashier", label: "Cashier" },
  { value: "StoreManager", label: "Store Manager" },
];

const ACTIONS = {
  approve: {
    request: approveEmployee,
    verb: "approve",
    past: "approved",
    label: "Approve",
  },
  reject: {
    request: rejectEmployee,
    verb: "reject",
    past: "rejected",
    label: "Reject",
  },
  disable: {
    request: disableEmployee,
    verb: "disable",
    past: "disabled",
    label: "Disable",
  },
  enable: {
    request: enableEmployee,
    verb: "re-enable",
    past: "re-enabled",
    label: "Re-enable",
  },
};

const statusTone = {
  Pending: "warning",
  Active: "success",
  Disabled: "danger",
  Rejected: "neutral",
};

// UI-only styles
const avatarTone = {
  Pending: "from-amber-400 to-orange-500 shadow-amber-500/30",
  Active: "from-indigo-600 to-violet-600 shadow-indigo-500/30",
  Disabled: "from-rose-500 to-pink-600 shadow-rose-500/30",
  Rejected: "from-slate-400 to-slate-500 shadow-slate-500/25",
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

const EmployeeActions = ({ employee, onSelect, disabled }) => {
  if (employee.status === "Pending") {
    return (
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={disabled}
          onClick={() => onSelect(employee, "approve")}
        >
          <Check className="h-3.5 w-3.5" />
          Approve
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onSelect(employee, "reject")}
        >
          <X className="h-3.5 w-3.5" />
          Reject
        </Button>
      </div>
    );
  }
  if (employee.status === "Active") {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => onSelect(employee, "disable")}
      >
        <Power className="h-3.5 w-3.5" />
        Disable
      </Button>
    );
  }
  if (employee.status === "Disabled") {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => onSelect(employee, "enable")}
      >
        <UserCheck className="h-3.5 w-3.5" />
        Re-enable
      </Button>
    );
  }
  return <span className="text-xs text-slate-400">No actions available</span>;
};

export const EmployeesPage = () => {
  const [employees, setEmployees] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedAction, setSelectedAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const debouncedSearch = useDebounce(search, 300);
  const refreshEmployees = useCallback(
    () => setRefreshTick((current) => current + 1),
    [],
  );
  useDashboardSync([DASHBOARD_EVENTS.EMPLOYEES_CHANGED], refreshEmployees);

  useEffect(() => {
    let active = true;
    getEmployees({
      search: debouncedSearch,
      role,
      status,
      page,
      limit: 15,
    })
      .then((response) => {
        if (!active) return;
        setEmployees(response.data.employees || []);
        setPagination(
          response.data.pagination || { page: 1, totalPages: 1, total: 0 },
        );
        setError("");
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to load employee accounts.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, role, status, page, refreshTick]);

  const handleAction = async () => {
    if (!selectedAction) return;
    setActionLoading(true);
    setError("");
    try {
      const action = ACTIONS[selectedAction.action];
      await action.request(selectedAction.employee.id);
      setNotice(`${selectedAction.employee.name} was ${action.past}.`);
      setSelectedAction(null);
      setLoading(true);
      setRefreshTick((current) => current + 1);
    } catch (requestError) {
      setError(requestError.message || "Unable to update employee status.");
      setSelectedAction(null);
    } finally {
      setActionLoading(false);
    }
  };

  const setFilter = (setter) => (event) => {
    setLoading(true);
    setter(event.target.value);
    setPage(1);
  };

  const handleSearch = (event) => {
    setLoading(true);
    setSearch(event.target.value);
    setPage(1);
  };

  const handlePageChange = (nextPage) => {
    setLoading(true);
    setPage(nextPage);
  };

  const dialogCopy = selectedAction ? ACTIONS[selectedAction.action] : null;

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <PageBanner
          title="Employee Requests"
          subtitle="Review staff registrations and control employee access."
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
              role="status"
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

        <AnimatePresence initial={false}>
          {error && !loading && (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <ErrorState
                message={error}
                onRetry={() => {
                  setLoading(true);
                  setRefreshTick((current) => current + 1);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatedCard>
          {/* Filters */}
          <div className="mb-6 rounded-2xl border border-slate-200/70 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 p-3 transition-shadow duration-300 focus-within:shadow-md focus-within:shadow-indigo-500/10">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(16rem,1fr)_12rem_12rem]">
              <div className="min-w-0 sm:col-span-2 xl:col-span-1">
                <Input
                  id="employee-search"
                  type="search"
                  placeholder="Search name, email or mobile"
                  icon={Search}
                  value={search}
                  onChange={handleSearch}
                  aria-label="Search employees by name, email or mobile"
                />
              </div>
              <Select
                id="employee-role-filter"
                options={ROLE_OPTIONS}
                value={role}
                onChange={setFilter(setRole)}
                aria-label="Filter employees by role"
              />
              <Select
                id="employee-status-filter"
                options={STATUS_OPTIONS}
                value={status}
                onChange={setFilter(setStatus)}
                aria-label="Filter employees by status"
              />
            </div>
          </div>

          {loading ? (
            <LoadingState label="Loading employee requests..." />
          ) : error ? null : employees.length === 0 ? (
            <EmptyState
              title="No employees found"
              description="Try changing the search text or filters."
              action={
                <span className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50/70 px-4 py-1.5 text-xs font-medium text-indigo-700 shadow-sm">
                  <Clock3 className="h-3.5 w-3.5 text-indigo-500" />
                  New signup requests appear here
                </span>
              }
            />
          ) : (
            <>
              {/* Mobile cards */}
              <div
                className="grid grid-cols-1 gap-4 md:hidden"
                data-pagination-content="employees"
              >
                {employees.map((employee, idx) => (
                  <motion.div
                    key={employee.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileTap={{ scale: 0.99 }}
                    transition={{
                      duration: 0.25,
                      delay: 0.04 * idx,
                      ease: "easeOut",
                    }}
                    className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-lg hover:shadow-indigo-500/10"
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-400"
                    />
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <motion.span
                          aria-hidden="true"
                          initial={{ scale: 0.6, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{
                            type: "spring",
                            stiffness: 380,
                            damping: 22,
                            delay: 0.04 * idx + 0.08,
                          }}
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-base font-bold text-white uppercase shadow-md ${
                            avatarTone[employee.status] || avatarTone.Rejected
                          }`}
                        >
                          {employee.name?.charAt(0)}
                        </motion.span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {employee.name}
                          </p>
                          <p className="truncate text-sm text-slate-500">
                            {employee.email}
                          </p>
                          <p className="text-sm text-slate-500">
                            {employee.mobile || "No mobile"}
                          </p>
                        </div>
                      </div>
                      <Badge tone={statusTone[employee.status] || "neutral"}>
                        {employee.status}
                      </Badge>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-slate-50 to-indigo-50/70 px-3 py-3">
                      <div className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {employee.role === "StoreManager"
                            ? "Store Manager"
                            : employee.role}
                        </span>
                        <span className="mx-1.5">·</span>
                        Requested {formatDate(employee.createdAt)}
                      </div>
                      <EmployeeActions
                        employee={employee}
                        onSelect={(target, action) =>
                          setSelectedAction({ employee: target, action })
                        }
                        disabled={actionLoading}
                      />
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="no-scrollbar hidden overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs md:block">
                <table
                  className="w-full min-w-[760px] text-left text-sm"
                  data-pagination-content="employees"
                >
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 text-[11px] tracking-wider text-slate-500 uppercase">
                      <th className="py-3.5 pr-4 pl-5 font-semibold">
                        Employee
                      </th>
                      <th className="px-4 py-3.5 font-semibold">Mobile</th>
                      <th className="px-4 py-3.5 font-semibold">Role</th>
                      <th className="px-4 py-3.5 font-semibold">Requested</th>
                      <th className="px-4 py-3.5 font-semibold">Status</th>
                      <th className="py-3.5 pr-5 pl-4 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {employees.map((employee, idx) => (
                      <motion.tr
                        key={employee.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.25,
                          delay: 0.04 * idx,
                          ease: "easeOut",
                        }}
                        className="group transition-colors duration-200 hover:bg-indigo-50/40"
                      >
                        <td className="py-4 pr-4 pl-5">
                          <div className="flex items-center gap-3.5">
                            <motion.span
                              aria-hidden="true"
                              initial={{ scale: 0.6, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              whileHover={{ scale: 1.1, rotate: -4 }}
                              transition={{
                                type: "spring",
                                stiffness: 380,
                                damping: 22,
                                delay: 0.04 * idx + 0.08,
                              }}
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-bold text-white uppercase shadow-md ${
                                avatarTone[employee.status] ||
                                avatarTone.Rejected
                              }`}
                            >
                              {employee.name?.charAt(0)}
                            </motion.span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900 transition-colors group-hover:text-indigo-700">
                                {employee.name}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {employee.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 font-mono text-xs whitespace-nowrap text-slate-600">
                          {employee.mobile || "—"}
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-slate-700 ring-1 ring-slate-200/70 ring-inset transition-colors group-hover:bg-white">
                            {employee.role === "StoreManager"
                              ? "Store Manager"
                              : employee.role}
                          </span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-slate-600">
                          {formatDate(employee.createdAt)}
                        </td>
                        <td className="px-4 py-4">
                          <Badge
                            tone={statusTone[employee.status] || "neutral"}
                          >
                            {employee.status}
                          </Badge>
                        </td>
                        <td className="py-4 pr-5 pl-4 text-right">
                          <div className="flex justify-end">
                            <EmployeeActions
                              employee={employee}
                              onSelect={(target, action) =>
                                setSelectedAction({ employee: target, action })
                              }
                              disabled={actionLoading}
                            />
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                onPageChange={handlePageChange}
                scopeId="employees"
                scrollKey={JSON.stringify([search, role, status])}
              />
            </>
          )}
        </AnimatedCard>
      </div>

      <ConfirmDialog
        isOpen={Boolean(selectedAction)}
        onClose={() => setSelectedAction(null)}
        onConfirm={handleAction}
        loading={actionLoading}
        title={
          dialogCopy
            ? `${dialogCopy.label} ${selectedAction?.employee.name}?`
            : "Confirm employee update"
        }
        message={
          selectedAction
            ? `Are you sure you want to ${dialogCopy.verb} ${selectedAction.employee.name} (${selectedAction.employee.role === "StoreManager" ? "Store Manager" : selectedAction.employee.role})?`
            : ""
        }
        confirmLabel={dialogCopy?.label || "Confirm"}
        confirmVariant={
          selectedAction?.action === "reject" ||
          selectedAction?.action === "disable"
            ? "danger"
            : "primary"
        }
      />
    </PageTransition>
  );
};
