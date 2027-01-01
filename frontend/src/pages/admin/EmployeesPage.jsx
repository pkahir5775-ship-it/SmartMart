import { useCallback, useEffect, useState } from "react";
import {
  Check,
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
import { LoadingState, TableSkeleton } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { NoticeBanner } from "../../components/common/NoticeBanner";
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
  Pending: "bg-warning-50 text-warning-700 ring-warning-200",
  Active: "bg-primary-50 text-primary-700 ring-primary-100",
  Disabled: "bg-danger-50 text-danger-700 ring-danger-200",
  Rejected: "bg-neutral-100 text-neutral-600 ring-outline",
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
  return <span className="text-xs text-content-muted">No actions available</span>;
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

        <NoticeBanner
          message={notice}
          tone="success"
          onDismiss={() => setNotice("")}
        />

        {error && !loading && (
          <ErrorState
            message={error}
            onRetry={() => {
              setLoading(true);
              setRefreshTick((current) => current + 1);
            }}
          />
        )}

        <AnimatedCard>
          {/* Filters */}
          <div className="sm-filter-bar mb-5">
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
            <>
              <div className="hidden lg:block">
                <TableSkeleton rows={6} columns={6} />
              </div>
              <div className="lg:hidden">
                <LoadingState label="Loading employee requests..." />
              </div>
            </>
          ) : error ? null : employees.length === 0 ? (
            <EmptyState
              title="No employees found"
              description="Try changing the search text or filters."
              action={
                <span className="inline-flex items-center gap-2 rounded-full border border-primary-100 bg-primary-50 px-4 py-1.5 text-xs font-medium text-primary-700">
                  <Clock3 className="h-3.5 w-3.5 text-primary-600" />
                  New signup requests appear here
                </span>
              }
            />
          ) : (
            <>
              {/* Mobile & Tablet cards */}
              <div
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden"
                data-pagination-content="employees"
              >
                {employees.map((employee) => (
                  <div
                    key={employee.id}
                    className="sm-mobile-card min-w-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-sm font-bold uppercase ring-1 ${
                            avatarTone[employee.status] || avatarTone.Rejected
                          }`}
                        >
                          {employee.name?.charAt(0)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-content">
                            {employee.name}
                          </p>
                          <p className="truncate text-xs text-content-muted">
                            {employee.email}
                          </p>
                          <p className="text-xs text-content-muted">
                            {employee.mobile || "No mobile"}
                          </p>
                        </div>
                      </div>
                      <Badge tone={statusTone[employee.status] || "neutral"}>
                        {employee.status}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control bg-surface-muted px-3 py-2.5">
                      <div className="text-xs text-content-muted">
                        <span className="font-semibold text-neutral-700">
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
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="sm-table-wrap hidden lg:block">
                <table
                  className="sm-table min-w-[760px]"
                  data-pagination-content="employees"
                >
                  <thead>
                    <tr>
                      <th className="pl-5">Employee</th>
                      <th>Mobile</th>
                      <th>Role</th>
                      <th>Requested</th>
                      <th>Status</th>
                      <th className="pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map((employee) => (
                      <tr key={employee.id}>
                        <td className="pl-5">
                          <div className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-sm font-bold uppercase ring-1 ${
                                avatarTone[employee.status] ||
                                avatarTone.Rejected
                              }`}
                            >
                              {employee.name?.charAt(0)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-content">
                                {employee.name}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-content-muted">
                                {employee.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="font-mono text-xs whitespace-nowrap text-neutral-600">
                          {employee.mobile || "—"}
                        </td>
                        <td>
                          <span className="inline-flex rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-neutral-700 ring-1 ring-outline ring-inset">
                            {employee.role === "StoreManager"
                              ? "Store Manager"
                              : employee.role}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-neutral-600">
                          {formatDate(employee.createdAt)}
                        </td>
                        <td>
                          <Badge
                            tone={statusTone[employee.status] || "neutral"}
                          >
                            {employee.status}
                          </Badge>
                        </td>
                        <td className="pr-5 text-right">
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
                      </tr>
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
