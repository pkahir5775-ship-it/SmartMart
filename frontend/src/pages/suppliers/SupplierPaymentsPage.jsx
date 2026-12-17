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
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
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

const inputClassName =
  "h-11 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content outline-none transition-colors hover:border-neutral-300 focus:border-primary-600 focus:ring-4 focus:ring-primary-600/10";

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

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="text-xs font-semibold"
            >
              Dismiss
            </button>
          </div>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                From date
              </span>
              <span className="relative block">
                <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                To date
              </span>
              <span className="relative block">
                <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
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
          {supplierError && (
            <p role="alert" className="mt-3 text-xs text-rose-700">
              {supplierError}
            </p>
          )}
          <p className="mt-4 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">
            Purchase date filters apply to purchase orders; payment history uses
            the recorded payment date. Balances include approved and received
            purchase orders, using the saved purchase total including tax.
          </p>
        </section>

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
                  <div className="hidden overflow-x-auto md:block">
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
                  <div className="divide-y divide-neutral-100 md:hidden">
                    {supplierSummaries.map((summary) => (
                      <div key={summary.supplierId} className="space-y-2 p-4 text-xs">
                        <p className="text-sm font-semibold text-content">{summary.supplierName}</p>
                        <div className="grid grid-cols-3 gap-2 rounded-control bg-surface-muted p-2.5">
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

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Outstanding purchase bills
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Record full or partial payments against a purchase order.
                  </p>
                </div>
                <select
                  aria-label="Filter bill payment status"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-48"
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
                <EmptyState
                  title="No outstanding bills"
                  description="There are no unpaid or partially paid purchase orders for these filters."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table
                    className="w-full min-w-[800px] text-left text-sm"
                    data-pagination-content="supplier-bills"
                  >
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold sm:px-5">Purchase bill / PO</th>
                        <th className="px-3 py-3 font-semibold">Supplier</th>
                        <th className="px-3 py-3 font-semibold">Order date</th>
                        <th className="px-3 py-3 text-right font-semibold">Total</th>
                        <th className="px-3 py-3 text-right font-semibold">Paid</th>
                        <th className="px-3 py-3 text-right font-semibold">Due</th>
                        <th className="px-4 py-3 text-right font-semibold sm:pr-5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bills.map((bill) => (
                        <tr key={bill._id} className="hover:bg-slate-50">
                          <td className="px-4 py-3.5 sm:px-5">
                            <span className="block font-mono font-semibold text-indigo-700">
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
                          <td className="px-3 py-3.5 font-medium text-slate-700">
                            {bill.supplierId?.name || "Supplier"}
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap text-slate-600">
                            {formatDate(bill.orderDate)}
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums">
                            {formatCurrency(bill.totalAmount)}
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums">
                            {formatCurrency(bill.paidAmount)}
                          </td>
                          <td className="px-3 py-3.5 text-right font-semibold text-amber-700 tabular-nums">
                            {formatCurrency(bill.outstandingBalance)}
                          </td>
                          <td className="px-4 py-3.5 text-right sm:pr-5">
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
                  <div className="px-4 pb-4 sm:px-5">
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
                </div>
              )}
            </section>
          </>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
            <h2 className="text-base font-semibold text-slate-900">
              Supplier payment history
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Recorded payment date, supplier, purchase reference, and staff member.
            </p>
            {targetPaymentId && (
              <p role="status" className="mt-2 text-xs text-indigo-700">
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
            <LoadingState label="Loading supplier payment history..." />
          ) : payments.length === 0 ? (
            <EmptyState
              title="No supplier payments found"
              description={
                targetPaymentId
                  ? "This payment is no longer available."
                  : "Recorded payments matching these filters will appear here."
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table
                className="w-full min-w-[700px] text-left text-sm"
                data-pagination-content="supplier-payment-history"
              >
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold sm:px-5">Payment date</th>
                    <th className="px-3 py-3 font-semibold">Supplier</th>
                    <th className="px-3 py-3 font-semibold">Purchase bill / PO</th>
                    <th className="px-3 py-3 font-semibold">Recorded by</th>
                    <th className="px-4 py-3 text-right font-semibold sm:pr-5">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((payment) => (
                    <tr
                      key={payment._id}
                      className={
                        payment._id === targetPaymentId
                          ? "bg-indigo-50"
                          : "hover:bg-slate-50"
                      }
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap sm:px-5">
                        {formatDate(payment.paymentDate)}
                      </td>
                      <td className="px-3 py-3.5 font-medium text-slate-800">
                        {payment.supplierName}
                      </td>
                      <td className="px-3 py-3.5">
                        <span className="font-mono text-indigo-700">
                          {payment.purchaseInvoiceNumber}
                        </span>
                        {payment.reference && (
                          <span className="mt-0.5 block text-xs text-slate-500">
                            Ref: {payment.reference}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-slate-600">
                        {payment.recordedByName}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-emerald-700 tabular-nums sm:pr-5">
                        {formatCurrency(payment.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-4 pb-4 sm:px-5">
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
            </div>
          )}
        </section>

        <Modal
          isOpen={Boolean(selectedBill)}
          onClose={closePaymentForm}
          title="Record supplier payment"
        >
          {selectedBill && (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <p className="font-mono font-semibold text-indigo-700">
                  {selectedBill.poNumber}
                </p>
                <p className="mt-1 font-medium text-slate-800">
                  {selectedBill.supplierId?.name || "Supplier"}
                </p>
                <div className="mt-3 flex justify-between gap-3 text-xs text-slate-600">
                  <span>Bill total</span>
                  <span>{formatCurrency(selectedBill.totalAmount)}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-xs text-slate-600">
                  <span>Previously paid</span>
                  <span>{formatCurrency(selectedBill.paidAmount)}</span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-sm font-semibold text-amber-700">
                  <span>Outstanding</span>
                  <span>{formatCurrency(selectedBill.outstandingBalance)}</span>
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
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
                  className="mt-1 text-xs font-medium text-indigo-700 hover:text-indigo-900"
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
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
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
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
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
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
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
                <p role="alert" className="text-sm text-rose-700">
                  {paymentError}
                </p>
              )}
              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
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
