import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  CalendarDays,
  CheckCircle2,
  CreditCard,
  RotateCcw,
  Wallet
} from "lucide-react";
import {
  createSupplierPayment,
  getSupplierPaymentHistory,
  getSupplierPaymentOverview,
  getSuppliers
} from "../../api/supplier.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState, TableSkeleton } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import {
  MobileFiltersButton,
  MobileFiltersModal
} from "../../components/common/MobileFiltersModal";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { PageBanner } from "../../components/common/PageHeader";
import { Pagination } from "../../components/common/Pagination";
import { PageTransition } from "../../components/motion/PageTransition";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDate } from "../../utils/formatDate";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const localDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const makeInitialRange = () => {
  const dateTo = new Date();
  const dateFrom = new Date(dateTo);
  dateFrom.setDate(dateFrom.getDate() - 29);
  return {
    dateFrom: localDateString(dateFrom),
    dateTo: localDateString(dateTo)
  };
};

const inputClassName = "sm-input";

const PAYMENT_STATUS_BADGE = {
  unpaid: "warning",
  partial: "info",
  paid: "success"
};

const toCents = (value) => Math.round((Number(value) || 0) * 100);

export const SupplierPaymentsPage = () => {
  const location = useLocation();
  const targetPaymentId =
    location.state?.notificationTarget?.type === "supplier_payment"
      ? location.state.notificationTarget.recordId
      : "";
  const [range, setRange] = useState(makeInitialRange);
  const [supplierId, setSupplierId] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("outstanding");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [billPage, setBillPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [supplierRefreshTick, setSupplierRefreshTick] = useState(0);

  const [suppliers, setSuppliers] = useState([]);
  const [supplierError, setSupplierError] = useState("");
  const [overview, setOverview] = useState(null);
  const [overviewLoadedKey, setOverviewLoadedKey] = useState("");
  const [overviewRequestError, setOverviewRequestError] = useState("");
  const [history, setHistory] = useState(null);
  const [historyLoadedKey, setHistoryLoadedKey] = useState("");
  const [historyRequestError, setHistoryRequestError] = useState("");

  const [selectedBill, setSelectedBill] = useState(null);
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(localDateString(new Date()));
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [notice, setNotice] = useState("");

  const invalidDateRange = Boolean(
    range.dateFrom && range.dateTo && range.dateFrom > range.dateTo
  );
  const overviewParams = useMemo(
    () => ({
      ...range,
      supplierId,
      paymentStatus,
      page: billPage,
      limit: 12
    }),
    [range, supplierId, paymentStatus, billPage]
  );
  const historyParams = useMemo(
    () => ({
      ...(targetPaymentId ? { paymentId: targetPaymentId } : { ...range, supplierId }),
      page: targetPaymentId ? 1 : historyPage,
      limit: 12
    }),
    [range, supplierId, historyPage, targetPaymentId]
  );
  const overviewRequestKey = JSON.stringify({ ...overviewParams, refreshTick });
  const historyRequestKey = JSON.stringify({ ...historyParams, refreshTick });
  const refreshPayments = useCallback(
    () => setRefreshTick((current) => current + 1),
    [],
  );
  const refreshSuppliers = useCallback(
    () => setSupplierRefreshTick((current) => current + 1),
    [],
  );
  useDashboardSync(
    [
      DASHBOARD_EVENTS.SUPPLIER_PAYMENTS_CHANGED,
      DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
    ],
    refreshPayments,
  );
  useDashboardSync([DASHBOARD_EVENTS.SUPPLIERS_CHANGED], refreshSuppliers);

  useEffect(() => {
    let active = true;
    getSuppliers({ isActive: "all", page: 1, limit: 100 })
      .then((response) => {
        if (active) {
          setSuppliers(response.data.suppliers || []);
          setSupplierError("");
        }
      })
      .catch((error) => {
        if (active) {
          setSupplierError(error.message || "Unable to load supplier filters.");
        }
      });
    return () => {
      active = false;
    };
  }, [supplierRefreshTick]);

  useEffect(() => {
    let active = true;
    if (invalidDateRange) return undefined;

    getSupplierPaymentOverview(overviewParams)
      .then((response) => {
        if (active) {
          setOverview(response.data);
          setOverviewRequestError("");
          setOverviewLoadedKey(overviewRequestKey);
        }
      })
      .catch((error) => {
        if (active) {
          setOverview(null);
          setOverviewRequestError(error.message || "Unable to load supplier balances.");
          setOverviewLoadedKey(overviewRequestKey);
        }
      });
    return () => {
      active = false;
    };
  }, [overviewParams, overviewRequestKey, invalidDateRange]);

  useEffect(() => {
    let active = true;
    if (invalidDateRange && !targetPaymentId) return undefined;

    getSupplierPaymentHistory(historyParams)
      .then((response) => {
        if (active) {
          setHistory(response.data);
          setHistoryRequestError("");
          setHistoryLoadedKey(historyRequestKey);
        }
      })
      .catch((error) => {
        if (active) {
          setHistory(null);
          setHistoryRequestError(error.message || "Unable to load payment history.");
          setHistoryLoadedKey(historyRequestKey);
        }
      });
    return () => {
      active = false;
    };
  }, [historyParams, historyRequestKey, invalidDateRange, targetPaymentId]);

  const supplierSummaryRows = overview?.supplierSummaries;
  const supplierSummaries = useMemo(
    () => supplierSummaryRows || [],
    [supplierSummaryRows]
  );
  const bills = overview?.bills || [];
  const payments = history?.payments || [];
  const overviewLoading =
    !invalidDateRange && overviewLoadedKey !== overviewRequestKey;
  const historyDateRangeInvalid = invalidDateRange && !targetPaymentId;
  const historyLoading =
    !historyDateRangeInvalid && historyLoadedKey !== historyRequestKey;
  const overviewError = invalidDateRange
    ? "End date must be on or after start date."
    : overviewLoadedKey === overviewRequestKey
      ? overviewRequestError
      : "";
  const historyError = historyDateRangeInvalid
    ? "End date must be on or after start date."
    : historyLoadedKey === historyRequestKey
      ? historyRequestError
      : "";
  const totals = useMemo(
    () =>
      supplierSummaries.reduce(
        (result, summary) => ({
          purchases: result.purchases + Number(summary.totalPurchaseAmount || 0),
          paid: result.paid + Number(summary.totalPaidAmount || 0),
          outstanding:
            result.outstanding + Number(summary.outstandingBalance || 0)
        }),
        { purchases: 0, paid: 0, outstanding: 0 }
      ),
    [supplierSummaries]
  );

  const updateRange = (key, value) => {
    setRange((current) => ({ ...current, [key]: value }));
    setBillPage(1);
    setHistoryPage(1);
  };

  const resetFilters = () => {
    setRange(makeInitialRange());
    setSupplierId("");
    setPaymentStatus("outstanding");
    setBillPage(1);
    setHistoryPage(1);
  };

  const rotateIdempotencyKey = () => {
    if (!globalThis.crypto?.randomUUID) return;
    setIdempotencyKey(globalThis.crypto.randomUUID());
  };

  const openPaymentForm = (bill) => {
    if (typeof globalThis.crypto?.randomUUID !== "function") {
      setPaymentError("Secure payment submission is not available in this browser.");
      return;
    }
    setSelectedBill(bill);
    setAmount("");
    setPaymentDate(localDateString(new Date()));
    setReference("");
    setNotes("");
    setPaymentError("");
    setIdempotencyKey(globalThis.crypto.randomUUID());
  };

  const closePaymentForm = () => {
    if (savingPayment) return;
    setSelectedBill(null);
    setPaymentError("");
    setIdempotencyKey("");
  };

  const handleRecordPayment = async (event) => {
    event.preventDefault();
    if (!selectedBill || savingPayment) return;
    const paymentCents = toCents(amount);
    const outstandingCents = toCents(selectedBill.outstandingBalance);
    if (!Number.isSafeInteger(paymentCents) || paymentCents <= 0) {
      setPaymentError("Enter a payment amount greater than zero.");
      return;
    }
    if (Math.abs(Number(amount) * 100 - paymentCents) >= 1e-8) {
      setPaymentError("Payment amount can have at most two decimal places.");
      return;
    }
    if (paymentCents > outstandingCents) {
      setPaymentError("Payment cannot exceed the bill's outstanding balance.");
      return;
    }
    setSavingPayment(true);
    setPaymentError("");
    try {
      const response = await createSupplierPayment(
        {
          purchaseOrderId: selectedBill._id,
          amount: paymentCents / 100,
          paymentDate,
          reference,
          notes
        },
        idempotencyKey
      );
      setNotice(
        `${formatCurrency(response.data.payment.amount)} payment recorded for ${selectedBill.poNumber}.`
      );
      setSelectedBill(null);
      setIdempotencyKey("");
      setRefreshTick((current) => current + 1);
    } catch (error) {
      setPaymentError(error.message || "Unable to record supplier payment.");
    } finally {
      setSavingPayment(false);
    }
  };

  const updatePaymentField = (setter, value) => {
    setter(value);
    if (!savingPayment && idempotencyKey && globalThis.crypto?.randomUUID) {
      setIdempotencyKey(globalThis.crypto.randomUUID());
    }
  };

  const renderFilterFields = () => (
    <>
      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-neutral-700">
          From date
        </span>
        <span className="relative block min-w-0">
          <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            aria-label="From date"
            className={`${inputClassName} pl-10`}
            type="date"
            value={range.dateFrom}
            onChange={(event) => updateRange("dateFrom", event.target.value)}
          />
        </span>
      </label>
      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-neutral-700">
          To date
        </span>
        <span className="relative block min-w-0">
          <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            aria-label="To date"
            className={`${inputClassName} pl-10`}
            type="date"
            value={range.dateTo}
            onChange={(event) => updateRange("dateTo", event.target.value)}
          />
        </span>
      </label>
      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-neutral-700">
          Supplier
        </span>
        <select
          aria-label="Filter by supplier"
          className={inputClassName}
          value={supplierId}
          onChange={(event) => {
            setSupplierId(event.target.value);
            setBillPage(1);
            setHistoryPage(1);
          }}
        >
          <option value="">All suppliers</option>
          {suppliers.map((supplier) => (
            <option key={supplier._id} value={supplier._id}>
              {supplier.name}
              {supplier.isActive ? "" : " (Inactive)"}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const renderFilterNotice = () => (
    <>
      {supplierError && (
        <p role="alert" className="mt-3 text-xs text-danger-700">
          {supplierError}
        </p>
      )}
      <p className="mt-4 rounded-control bg-surface-muted px-3.5 py-2.5 text-xs leading-relaxed text-content-muted">
        Purchase date filters apply to purchase orders; payment history uses
        the recorded payment date. Balances include approved and received
        purchase orders, using the saved purchase total including tax.
      </p>
    </>
  );

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Supplier Payments"
          subtitle="Track supplier balances, outstanding purchase bills, and recorded payments."
          actions={
            <Badge tone="info">
              <Wallet className="h-3.5 w-3.5" />
              Admin &amp; Store Manager
            </Badge>
          }
        />

        <NoticeBanner
          message={notice}
          tone="success"
          onDismiss={() => setNotice("")}
        />

        <MobileFiltersButton onClick={() => setFiltersOpen(true)} />

        <section className="hidden rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5 lg:block">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            {renderFilterFields()}
            <div className="flex gap-2 lg:justify-end">
              <Button variant="outline" onClick={resetFilters}>
                <RotateCcw className="h-4 w-4" />
                Reset
              </Button>
              <Button
                variant="outline"
                onClick={() => setRefreshTick((current) => current + 1)}
                disabled={overviewLoading || historyLoading}
              >
                Refresh
              </Button>
            </div>
          </div>
          {renderFilterNotice()}
        </section>

        <MobileFiltersModal
          isOpen={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          onReset={resetFilters}
          resetLabel="Reset"
          title="Supplier payment filters"
        >
          <div className="grid min-w-0 grid-cols-1 gap-3">
            {renderFilterFields()}
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setRefreshTick((current) => current + 1)}
            disabled={overviewLoading || historyLoading}
          >
            Refresh
          </Button>
          {renderFilterNotice()}
        </MobileFiltersModal>

        {overviewError ? (
          <ErrorState
            message={overviewError}
            onRetry={() => setRefreshTick((current) => current + 1)}
          />
        ) : overviewLoading ? (
          <LoadingState label="Loading supplier balances..." />
        ) : (
          <>
            <section
              aria-label="Supplier payment totals"
              className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4"
            >
              <DashboardStatCard
                title="Total Purchases"
                value={formatCurrency(totals.purchases)}
                subtitle="approved and received orders"
                icon={CreditCard}
                accent="indigo"
              />
              <DashboardStatCard
                title="Total Paid"
                value={formatCurrency(totals.paid)}
                subtitle="supplier payments recorded"
                icon={CheckCircle2}
                accent="emerald"
              />
              <DashboardStatCard
                title="Outstanding"
                value={formatCurrency(totals.outstanding)}
                subtitle="remaining supplier balances"
                icon={Wallet}
                accent="amber"
              />
            </section>

            <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              <div className="border-b border-neutral-100 px-4 py-4 sm:px-5">
                <h2 className="text-base font-semibold text-content">
                  Supplier balances
                </h2>
                <p className="mt-1 text-xs text-content-muted">
                  Purchase totals and outstanding balances for the selected period.
                </p>
              </div>
              {supplierSummaries.length === 0 ? (
                <EmptyState
                  title="No supplier purchases found"
                  description="Try a different date range or supplier filter."
                />
              ) : (
                <>
                  <div className="no-scrollbar hidden overflow-x-auto lg:block">
                    <table className="sm-table min-w-[620px]">
                      <thead>
                        <tr>
                          <th>Supplier</th>
                          <th className="text-right">Purchases</th>
                          <th className="text-right">Paid</th>
                          <th className="text-right">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody>
                        {supplierSummaries.map((summary) => (
                          <tr key={summary.supplierId}>
                            <td>
                              <span className="block font-semibold text-content">
                                {summary.supplierName}
                              </span>
                              {summary.companyName && (
                                <span className="mt-0.5 block text-xs text-content-muted">
                                  {summary.companyName}
                                </span>
                              )}
                            </td>
                            <td className="text-right tabular-nums">
                              {formatCurrency(summary.totalPurchaseAmount)}
                            </td>
                            <td className="text-right tabular-nums">
                              {formatCurrency(summary.totalPaidAmount)}
                            </td>
                            <td className="text-right font-semibold text-warning-700 tabular-nums">
                              {formatCurrency(summary.outstandingBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="divide-y divide-neutral-100 lg:hidden">
                    {supplierSummaries.map((summary) => (
                      <div key={summary.supplierId} className="space-y-2 p-4 text-xs">
                        <p className="text-sm font-semibold text-content">{summary.supplierName}</p>
                        <div className="grid grid-cols-1 gap-2 rounded-control bg-surface-muted p-2.5 min-[380px]:grid-cols-3">
                          <div>
                            <p className="text-content-muted">Purchases</p>
                            <p className="mt-0.5 font-medium tabular-nums">{formatCurrency(summary.totalPurchaseAmount)}</p>
                          </div>
                          <div>
                            <p className="text-content-muted">Paid</p>
                            <p className="mt-0.5 font-medium tabular-nums">{formatCurrency(summary.totalPaidAmount)}</p>
                          </div>
                          <div>
                            <p className="text-content-muted">Due</p>
                            <p className="mt-0.5 font-semibold text-warning-700 tabular-nums">{formatCurrency(summary.outstandingBalance)}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              <div className="flex flex-col gap-3 border-b border-neutral-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2 className="text-base font-semibold text-content">
                    Outstanding purchase bills
                  </h2>
                  <p className="mt-1 text-xs text-content-muted">
                    Record full or partial payments against a purchase order.
                  </p>
                </div>
                <select
                  aria-label="Filter bill payment status"
                  className="h-10 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content transition-colors hover:border-neutral-300 focus:border-primary-600 focus:outline-none focus:ring-4 focus:ring-primary-600/10 sm:w-48"
                  value={paymentStatus}
                  onChange={(event) => {
                    setPaymentStatus(event.target.value);
                    setBillPage(1);
                  }}
                >
                  <option value="outstanding">All outstanding</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="partial">Partially paid</option>
                  <option value="all">All bill statuses</option>
                </select>
              </div>
              {bills.length === 0 ? (
                <div className="p-4 sm:p-5">
                  <EmptyState
                    title="No outstanding bills"
                    description="There are no unpaid or partially paid purchase orders for these filters."
                  />
                </div>
              ) : (
                <>
                  <div
                    className="no-scrollbar hidden overflow-x-auto lg:block"
                    data-pagination-content="supplier-bills"
                  >
                    <table className="sm-table min-w-[780px]">
                      <thead>
                        <tr>
                          <th className="sm:pl-5">Purchase bill / PO</th>
                          <th>Supplier</th>
                          <th>Order date</th>
                          <th className="text-right">Total</th>
                          <th className="text-right">Paid</th>
                          <th className="text-right">Due</th>
                          <th className="text-right sm:pr-5">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bills.map((bill) => (
                          <tr key={bill._id}>
                            <td className="sm:pl-5">
                              <span className="block font-mono font-semibold text-primary-700">
                                {bill.poNumber}
                              </span>
                              <Badge tone={PAYMENT_STATUS_BADGE[bill.paymentStatus] || "neutral"}>
                                {bill.paymentStatus === "partial"
                                  ? "Partially paid"
                                  : bill.paymentStatus === "paid"
                                    ? "Paid"
                                    : "Unpaid"}
                              </Badge>
                            </td>
                            <td className="font-medium text-neutral-700">
                              {bill.supplierId?.name || "Supplier"}
                            </td>
                            <td className="whitespace-nowrap text-neutral-600">
                              {formatDate(bill.orderDate)}
                            </td>
                            <td className="text-right tabular-nums">
                              {formatCurrency(bill.totalAmount)}
                            </td>
                            <td className="text-right tabular-nums">
                              {formatCurrency(bill.paidAmount)}
                            </td>
                            <td className="text-right font-semibold text-warning-700 tabular-nums">
                              {formatCurrency(bill.outstandingBalance)}
                            </td>
                            <td className="text-right sm:pr-5">
                              <Button
                                size="sm"
                                disabled={bill.paymentStatus === "paid"}
                                onClick={() => openPaymentForm(bill)}
                              >
                                {bill.paymentStatus === "paid" ? "Paid" : "Record payment"}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div
                    className="space-y-2.5 p-3 lg:hidden"
                    data-pagination-content="supplier-bills"
                  >
                    {bills.map((bill) => (
                      <article key={bill._id} className="sm-mobile-card space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono text-sm font-semibold text-primary-700 break-all">
                              {bill.poNumber}
                            </p>
                            <p className="mt-0.5 truncate font-medium text-neutral-700">
                              {bill.supplierId?.name || "Supplier"}
                            </p>
                            <p className="text-content-muted">{formatDate(bill.orderDate)}</p>
                          </div>
                          <Badge tone={PAYMENT_STATUS_BADGE[bill.paymentStatus] || "neutral"}>
                            {bill.paymentStatus === "partial"
                              ? "Partially paid"
                              : bill.paymentStatus === "paid"
                                ? "Paid"
                                : "Unpaid"}
                          </Badge>
                        </div>
                        <dl className="grid grid-cols-1 gap-2 rounded-control bg-surface-muted p-2.5 min-[380px]:grid-cols-3">
                          <div>
                            <dt className="text-content-muted">Total</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">
                              {formatCurrency(bill.totalAmount)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Paid</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">
                              {formatCurrency(bill.paidAmount)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Due</dt>
                            <dd className="mt-0.5 font-semibold text-warning-700 tabular-nums">
                              {formatCurrency(bill.outstandingBalance)}
                            </dd>
                          </div>
                        </dl>
                        <Button
                          size="sm"
                          className="w-full"
                          disabled={bill.paymentStatus === "paid"}
                          onClick={() => openPaymentForm(bill)}
                        >
                          {bill.paymentStatus === "paid" ? "Paid" : "Record payment"}
                        </Button>
                      </article>
                    ))}
                  </div>
                  <div className="border-t border-neutral-100 px-4 py-3 sm:px-5">
                    <Pagination
                      page={overview.pagination.page}
                      totalPages={overview.pagination.totalPages}
                      total={overview.pagination.total}
                      onPageChange={setBillPage}
                      scopeId="supplier-bills"
                      scrollKey={JSON.stringify([
                        range,
                        supplierId,
                        paymentStatus,
                      ])}
                    />
                  </div>
                </>
              )}
            </section>
          </>
        )}

        <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
          <div className="border-b border-neutral-100 px-4 py-4 sm:px-5">
            <h2 className="text-base font-semibold text-content">
              Supplier payment history
            </h2>
            <p className="mt-1 text-xs text-content-muted">
              Recorded payment date, supplier, purchase reference, and staff member.
            </p>
            {targetPaymentId && (
              <p role="status" className="mt-2 text-xs text-primary-700">
                Showing the payment referenced by this notification; date and supplier filters are not applied.
              </p>
            )}
          </div>
          {historyError ? (
            <div className="p-4 sm:p-5">
              <ErrorState
                message={historyError}
                onRetry={() => setRefreshTick((current) => current + 1)}
              />
            </div>
          ) : historyLoading ? (
            <div className="p-4 sm:p-5">
              <div className="hidden lg:block">
                <TableSkeleton rows={5} columns={5} />
              </div>
              <div className="lg:hidden">
                <LoadingState label="Loading payment history..." />
              </div>
            </div>
          ) : payments.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                title="No supplier payments found"
                description={
                  targetPaymentId
                    ? "This payment is no longer available."
                    : "Recorded payments matching these filters will appear here."
                }
              />
            </div>
          ) : (
            <>
              <div
                className="no-scrollbar hidden overflow-x-auto lg:block"
                data-pagination-content="supplier-payment-history"
              >
                <table className="sm-table min-w-[700px]">
                  <thead>
                    <tr>
                      <th className="sm:pl-5">Payment date</th>
                      <th>Supplier</th>
                      <th>Purchase bill / PO</th>
                      <th>Recorded by</th>
                      <th className="text-right sm:pr-5">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr
                        key={payment._id}
                        className={
                          payment._id === targetPaymentId
                            ? "bg-primary-50/70"
                            : undefined
                        }
                      >
                        <td className="whitespace-nowrap sm:pl-5">
                          {formatDate(payment.paymentDate)}
                        </td>
                        <td className="font-medium text-content">
                          {payment.supplierName}
                        </td>
                        <td>
                          <span className="font-mono text-primary-700">
                            {payment.purchaseInvoiceNumber}
                          </span>
                          {payment.reference && (
                            <span className="mt-0.5 block text-xs text-content-muted">
                              Ref: {payment.reference}
                            </span>
                          )}
                        </td>
                        <td className="text-neutral-600">
                          {payment.recordedByName}
                        </td>
                        <td className="text-right font-semibold text-success-700 tabular-nums sm:pr-5">
                          {formatCurrency(payment.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div
                className="space-y-2.5 p-3 lg:hidden"
                data-pagination-content="supplier-payment-history"
              >
                {payments.map((payment) => (
                  <article
                    key={payment._id}
                    className={`sm-mobile-card space-y-2 text-xs ${
                      payment._id === targetPaymentId ? "border-primary-300 bg-primary-50/40" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-content">
                          {payment.supplierName}
                        </p>
                        <p className="mt-0.5 font-mono text-primary-700 break-all">
                          {payment.purchaseInvoiceNumber}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-bold text-success-700 tabular-nums">
                        {formatCurrency(payment.amount)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-2 text-content-muted">
                      <span>{formatDate(payment.paymentDate)}</span>
                      <span>By {payment.recordedByName}</span>
                    </div>
                    {payment.reference && (
                      <p className="text-content-muted break-all">Ref: {payment.reference}</p>
                    )}
                  </article>
                ))}
              </div>
              <div className="border-t border-neutral-100 px-4 py-3 sm:px-5">
                <Pagination
                  page={history.pagination.page}
                  totalPages={history.pagination.totalPages}
                  total={history.pagination.total}
                  onPageChange={setHistoryPage}
                  scopeId="supplier-payment-history"
                  scrollKey={JSON.stringify([
                    range,
                    supplierId,
                    targetPaymentId,
                  ])}
                />
              </div>
            </>
          )}
        </section>

        <Modal
          isOpen={Boolean(selectedBill)}
          onClose={closePaymentForm}
          title="Record supplier payment"
          fullScreenMobile
          maxWidth="max-w-xl"
        >
          {selectedBill && (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="rounded-card border border-outline bg-surface-muted p-4 text-sm">
                <p className="font-mono font-semibold text-primary-700">
                  {selectedBill.poNumber}
                </p>
                <p className="mt-1 font-medium text-content">
                  {selectedBill.supplierId?.name || "Supplier"}
                </p>
                <div className="mt-3 flex justify-between gap-3 text-xs text-neutral-600">
                  <span>Bill total</span>
                  <span className="tabular-nums">{formatCurrency(selectedBill.totalAmount)}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-xs text-neutral-600">
                  <span>Previously paid</span>
                  <span className="tabular-nums">{formatCurrency(selectedBill.paidAmount)}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-sm font-semibold text-warning-700">
                  <span>Outstanding</span>
                  <span className="tabular-nums">{formatCurrency(selectedBill.outstandingBalance)}</span>
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-neutral-700">
                  Payment amount
                </span>
                <input
                  aria-label="Payment amount"
                  className={inputClassName}
                  type="number"
                  min="0.01"
                  max={selectedBill.outstandingBalance}
                  step="0.01"
                  required
                  value={amount}
                  onChange={(event) =>
                    updatePaymentField(setAmount, event.target.value)
                  }
                  disabled={savingPayment}
                />
                <button
                  type="button"
                  className="mt-1.5 text-xs font-semibold text-primary-700 hover:text-primary-800"
                  onClick={() => {
                    setAmount(selectedBill.outstandingBalance.toFixed(2));
                    rotateIdempotencyKey();
                  }}
                  disabled={savingPayment}
                >
                  Pay full outstanding balance
                </button>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-neutral-700">
                  Payment date
                </span>
                <input
                  aria-label="Payment date"
                  className={inputClassName}
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(event) =>
                    updatePaymentField(setPaymentDate, event.target.value)
                  }
                  disabled={savingPayment}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-neutral-700">
                  Reference (optional)
                </span>
                <input
                  aria-label="Payment reference"
                  className={inputClassName}
                  type="text"
                  maxLength={80}
                  value={reference}
                  onChange={(event) =>
                    updatePaymentField(setReference, event.target.value)
                  }
                  disabled={savingPayment}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-neutral-700">
                  Notes (optional)
                </span>
                <textarea
                  aria-label="Payment notes"
                  className={`${inputClassName} h-auto min-h-20 py-2.5`}
                  maxLength={250}
                  value={notes}
                  onChange={(event) =>
                    updatePaymentField(setNotes, event.target.value)
                  }
                  disabled={savingPayment}
                />
              </label>
              {paymentError && (
                <p role="alert" className="text-sm font-medium text-danger-700">
                  {paymentError}
                </p>
              )}
              <div className="flex flex-col-reverse gap-2 border-t border-neutral-100 pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closePaymentForm}
                  disabled={savingPayment}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingPayment}>
                  {savingPayment ? "Recording..." : "Record payment"}
                </Button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    </PageTransition>
  );
};
