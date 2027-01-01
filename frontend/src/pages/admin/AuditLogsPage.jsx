import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, Eye, Search, X } from "lucide-react";
import {
  getAuditLog,
  getAuditLogFilterOptions,
  getAuditLogs
} from "../../api/auditLogs.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  LoadingState,
  TableSkeleton
} from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import {
  MobileFiltersButton,
  MobileFiltersModal
} from "../../components/common/MobileFiltersModal";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { Pagination } from "../../components/common/Pagination";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import {
  buildAuditLogQuery,
  formatAuditLogDate,
  formatAuditLogValue
} from "./auditLogs.utils";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const INPUT_CLASS = "sm-input";

const INITIAL_FILTERS = {
  search: "",
  userId: "",
  role: "all",
  module: "all",
  action: "all",
  dateFrom: "",
  dateTo: ""
};

const labelize = (value = "") =>
  value
    .split(/[-_]/g)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

const FilterSelect = ({ label, value, options, onChange }) => (
  <label className="block min-w-0">
    <span className="mb-1.5 block text-xs font-medium text-content-muted">
      {label}
    </span>
    <select
      aria-label={label}
      className={INPUT_CLASS}
      value={value || "all"}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="all">All</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </label>
);

const ChangeList = ({ changes }) => {
  if (!changes?.length) {
    return (
      <p className="text-sm text-content-muted">
        No field-level changes recorded.
      </p>
    );
  }
  return (
    <div className="sm-table-wrap shadow-none">
      <table className="sm-table min-w-[440px]">
        <thead>
          <tr>
            <th>Field</th>
            <th>Before</th>
            <th>After</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.field}>
              <td className="font-medium text-content">
                {labelize(change.field)}
              </td>
              <td className="text-content-muted">
                {formatAuditLogValue(change.before)}
              </td>
              <td className="text-content-muted">
                {formatAuditLogValue(change.after)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const AuditLogsPage = () => {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [filterOptions, setFilterOptions] = useState({
    users: [],
    roles: [],
    modules: [],
    actions: []
  });
  const [optionsError, setOptionsError] = useState("");
  const [result, setResult] = useState({
    key: "",
    logs: [],
    pagination: null,
    error: ""
  });
  const [selectedLog, setSelectedLog] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestRef = useRef(0);
  const query = useMemo(() => buildAuditLogQuery(filters, page), [filters, page]);
  const requestKey = `${JSON.stringify(query)}:${refreshKey}`;
  const refreshAuditLogs = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync([DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED], refreshAuditLogs);

  useEffect(() => {
    let active = true;
    getAuditLogFilterOptions()
      .then((response) => {
        if (active) setFilterOptions(response.data);
      })
      .catch((error) => {
        if (active) setOptionsError(error.message || "Unable to load filter options.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getAuditLogs(query)
      .then((response) => {
        if (active) {
          setResult({
            key: requestKey,
            logs: response.data.logs || [],
            pagination: response.data.pagination || null,
            error: ""
          });
        }
      })
      .catch((error) => {
        if (active) {
          setResult({
            key: requestKey,
            logs: [],
            pagination: null,
            error: error.message || "Unable to load audit logs."
          });
        }
      });
    return () => {
      active = false;
    };
  }, [query, requestKey]);

  const loading = result.key !== requestKey;
  const logs = loading ? [] : result.logs;
  const error = !loading && result.key === requestKey ? result.error : "";
  const pagination = loading ? null : result.pagination;

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const renderSearchField = (desktop = false) => (
    <label className={`block min-w-0 ${desktop ? "lg:col-span-2" : ""}`}>
      <span className="mb-1.5 block text-xs font-medium text-content-muted">
        Search
      </span>
      <span className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          aria-label="Search audit logs"
          className={`${INPUT_CLASS} pl-10`}
          value={filters.search}
          onChange={(event) => updateFilter("search", event.target.value)}
          placeholder="Search users, references, or activity"
        />
      </span>
    </label>
  );

  const renderAdditionalFilters = () => (
    <>
      <FilterSelect
        label="User"
        value={filters.userId}
        options={filterOptions.users.map((user) => ({
          value: String(user.id),
          label: `${user.name} (${user.role})`
        }))}
        onChange={(value) => updateFilter("userId", value === "all" ? "" : value)}
      />
      <FilterSelect
        label="Role"
        value={filters.role}
        options={filterOptions.roles.map((role) => ({ value: role, label: role }))}
        onChange={(value) => updateFilter("role", value)}
      />
      <FilterSelect
        label="Module"
        value={filters.module}
        options={filterOptions.modules.map((module) => ({
          value: module,
          label: labelize(module)
        }))}
        onChange={(value) => updateFilter("module", value)}
      />
      <FilterSelect
        label="Action"
        value={filters.action}
        options={filterOptions.actions.map((action) => ({
          value: action,
          label: labelize(action)
        }))}
        onChange={(value) => updateFilter("action", value)}
      />
      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-content-muted">
          From date
        </span>
        <input
          aria-label="From date"
          className={INPUT_CLASS}
          type="date"
          value={filters.dateFrom}
          onChange={(event) => updateFilter("dateFrom", event.target.value)}
        />
      </label>
      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-content-muted">
          To date
        </span>
        <input
          aria-label="To date"
          className={INPUT_CLASS}
          type="date"
          value={filters.dateTo}
          onChange={(event) => updateFilter("dateTo", event.target.value)}
        />
      </label>
    </>
  );

  const clearFilterButton = (
    <Button variant="outline" className="w-full" onClick={clearFilters}>
      <X className="h-4 w-4" />
      Clear filters
    </Button>
  );

  const openDetails = async (id) => {
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    setSelectedLog(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const response = await getAuditLog(id);
      if (detailRequestRef.current === requestId) {
        setSelectedLog(response.data.log);
      }
    } catch (requestError) {
      if (detailRequestRef.current === requestId) {
        setDetailError(requestError.message || "Unable to load audit log details.");
      }
    } finally {
      if (detailRequestRef.current === requestId) setDetailLoading(false);
    }
  };

  const closeDetails = () => {
    detailRequestRef.current += 1;
    setSelectedLog(null);
    setDetailError("");
    setDetailLoading(false);
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Audit Logs"
          subtitle="Review an append-only history of important user and business activity."
          actions={
            <Badge tone="info">
              <ClipboardList className="h-3.5 w-3.5" />
              Admin only
            </Badge>
          }
        />

        <div className="grid items-end gap-3 md:hidden sm:grid-cols-[minmax(0,1fr)_auto]">
          {renderSearchField()}
          <MobileFiltersButton
            onClick={() => setFiltersOpen(true)}
            className="sm:w-auto"
          />
        </div>

        <section
          aria-label="Audit log filters"
          className="sm-filter-bar hidden lg:block"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {renderSearchField(true)}
            {renderAdditionalFilters()}
            <div className="flex items-end">
              {clearFilterButton}
            </div>
          </div>
          {optionsError && (
            <NoticeBanner
              tone="error"
              message={optionsError}
              className="mt-3"
            />
          )}
        </section>

        <MobileFiltersModal
          isOpen={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          onReset={clearFilters}
          resetLabel="Clear filters"
        >
          <div className="grid grid-cols-1 gap-3">
            {renderAdditionalFilters()}
          </div>
          {optionsError && (
            <NoticeBanner
              tone="error"
              message={optionsError}
            />
          )}
        </MobileFiltersModal>

        {error ? (
          <ErrorState
            message={error}
            onRetry={() => setRefreshKey((current) => current + 1)}
          />
        ) : loading ? (
          <>
            <div className="hidden lg:block">
              <TableSkeleton rows={6} columns={7} />
            </div>
            <div className="lg:hidden">
              <LoadingState label="Loading audit logs..." />
            </div>
          </>
        ) : logs.length === 0 ? (
          <EmptyState
            title="No audit activity found"
            description="Try changing the filters or date range."
          />
        ) : (
          <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
            <div
              className="no-scrollbar hidden overflow-x-auto lg:block"
              data-pagination-content="audit-logs"
            >
              <table className="sm-table min-w-[900px]">
                <thead>
                  <tr>
                    <th>Date &amp; time</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Module</th>
                    <th>Reference</th>
                    <th>Summary</th>
                    <th className="text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log._id}>
                      <td className="whitespace-nowrap text-neutral-600">
                        {formatAuditLogDate(log.createdAt)}
                      </td>
                      <td>
                        <div className="font-medium text-content">{log.actor.name}</div>
                        <div className="text-xs text-content-muted">{log.actor.role}</div>
                      </td>
                      <td>
                        <Badge tone="neutral">{labelize(log.action)}</Badge>
                      </td>
                      <td className="text-neutral-600">{labelize(log.module)}</td>
                      <td className="font-mono text-xs text-neutral-600">
                        {log.recordReference || log.recordId}
                      </td>
                      <td className="max-w-sm text-neutral-700">{log.summary}</td>
                      <td className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openDetails(log._id)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              className="space-y-2.5 p-3 lg:hidden"
              data-pagination-content="audit-logs"
            >
              {logs.map((log) => (
                <article key={log._id} className="sm-mobile-card space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-content">{log.actor.name}</p>
                      <p className="text-xs text-content-muted">
                        {log.actor.role} · {formatAuditLogDate(log.createdAt)}
                      </p>
                    </div>
                    <Badge tone="neutral">{labelize(log.action)}</Badge>
                  </div>
                  <p className="text-sm text-content">{log.summary}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-2.5">
                    <span className="font-mono text-xs text-content-muted break-all">
                      {labelize(log.module)} · {log.recordReference || log.recordId}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openDetails(log._id)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Button>
                  </div>
                </article>
              ))}
            </div>

            <div className="border-t border-outline px-4 py-3">
              <Pagination
                page={pagination?.page || page}
                totalPages={pagination?.totalPages || 1}
                total={pagination?.total || 0}
                onPageChange={setPage}
                scopeId="audit-logs"
                scrollKey={JSON.stringify(filters)}
              />
            </div>
          </section>
        )}
      </div>

      <Modal
        isOpen={Boolean(detailLoading || detailError || selectedLog)}
        onClose={closeDetails}
        title="Audit log details"
        subtitle={selectedLog?.summary || undefined}
        maxWidth="max-w-2xl"
        centered
      >
        {detailLoading ? (
          <LoadingState label="Loading details..." />
        ) : detailError ? (
          <ErrorState message={detailError} />
        ) : selectedLog ? (
          <div className="max-h-[70dvh] space-y-5 overflow-y-auto overscroll-contain pr-1">
            <dl className="grid grid-cols-1 gap-3 rounded-card border border-outline bg-surface-muted/70 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-content-muted">Date &amp; time</dt>
                <dd className="mt-1 font-medium text-content">
                  {formatAuditLogDate(selectedLog.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-content-muted">Actor</dt>
                <dd className="mt-1 font-medium text-content">
                  {selectedLog.actor.name} · {selectedLog.actor.role}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-content-muted">User ID</dt>
                <dd className="mt-1 break-all font-mono text-xs text-content">
                  {selectedLog.actor.userId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-content-muted">Record reference</dt>
                <dd className="mt-1 break-all font-mono text-xs text-content">
                  {selectedLog.recordReference || selectedLog.recordId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-content-muted">Record ID</dt>
                <dd className="mt-1 break-all font-mono text-xs text-content">
                  {selectedLog.recordId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-content-muted">Action / module</dt>
                <dd className="mt-1 font-medium text-content">
                  {labelize(selectedLog.action)} · {labelize(selectedLog.module)}
                </dd>
              </div>
            </dl>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-content">
                Recorded changes
              </h3>
              <ChangeList changes={selectedLog.changes} />
            </div>
          </div>
        ) : null}
      </Modal>
    </PageTransition>
  );
};
