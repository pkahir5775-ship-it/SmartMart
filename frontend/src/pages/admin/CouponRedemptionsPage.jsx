import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Eye,
  IndianRupee,
  ReceiptText,
  TicketPercent,
  X
} from "lucide-react";
import {
  getCouponRedemption,
  getCouponRedemptionAnalytics,
  getCouponRedemptions
} from "../../api/couponRedemptions.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const INPUT_CLASS =
  "h-11 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content outline-none transition-colors hover:border-neutral-300 focus:border-primary-600 focus:ring-4 focus:ring-primary-600/10";

const localDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const initialRange = () => {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 29);
  return {
    dateFrom: localDateString(start),
    dateTo: localDateString(end)
  };
};

const INITIAL_FILTERS = {
  couponCode: "",
  saleNumber: "",
  cashier: "",
  customer: ""
};

const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(value))
    : "—";

const detailRows = (redemption) => [
  ["Coupon code", redemption.couponCode],
  ["Sale number", redemption.saleNumber],
  ["Customer", redemption.customerName || "Walk-in Customer"],
  ["Cashier", redemption.cashierName],
  ["Sale subtotal", formatCurrency(redemption.subtotal)],
  ["Discount applied", formatCurrency(redemption.discountAmount)],
  ["Redemption date", formatDate(redemption.redeemedAt)]
];

export const CouponRedemptionsPage = () => {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [range, setRange] = useState(initialRange);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [historyResult, setHistoryResult] = useState({
    key: "",
    redemptions: [],
    pagination: null,
    error: ""
  });
  const [analyticsResult, setAnalyticsResult] = useState({
    key: "",
    analytics: null,
    error: ""
  });
  const [selectedRedemption, setSelectedRedemption] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const detailRequestRef = useRef(0);

  const invalidDateRange = Boolean(
    range.dateFrom &&
      range.dateTo &&
      range.dateFrom > range.dateTo
  );
  const query = useMemo(
    () => ({
      ...filters,
      ...range,
      page,
      limit: 20
    }),
    [filters, page, range]
  );
  const analyticsQuery = useMemo(
    () => ({ dateFrom: range.dateFrom, dateTo: range.dateTo }),
    [range]
  );
  const requestKey = `${JSON.stringify(query)}:${refreshKey}`;
  const analyticsRequestKey = `${JSON.stringify(analyticsQuery)}:${refreshKey}`;
  const refreshRedemptions = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.COUPONS_CHANGED, DASHBOARD_EVENTS.COUPON_REDEMPTIONS_CHANGED],
    refreshRedemptions,
  );

  useEffect(() => {
    if (invalidDateRange) return undefined;
    let active = true;
    getCouponRedemptions(query)
      .then((response) => {
        if (!active) return;
        setHistoryResult({
          key: requestKey,
          redemptions: response.data.redemptions || [],
          pagination: response.data.pagination || null,
          error: ""
        });
      })
      .catch((error) => {
        if (!active) return;
        setHistoryResult({
          key: requestKey,
          redemptions: [],
          pagination: null,
          error: error.message || "Unable to load coupon redemptions."
        });
      });
    return () => {
      active = false;
    };
  }, [invalidDateRange, query, requestKey]);

  useEffect(() => {
    if (invalidDateRange) return undefined;
    let active = true;
    getCouponRedemptionAnalytics(analyticsQuery)
      .then((response) => {
        if (!active) return;
        setAnalyticsResult({
          key: analyticsRequestKey,
          analytics: response.data,
          error: ""
        });
      })
      .catch((error) => {
        if (!active) return;
        setAnalyticsResult({
          key: analyticsRequestKey,
          analytics: null,
          error: error.message || "Unable to load coupon analytics."
        });
      });
    return () => {
      active = false;
    };
  }, [analyticsQuery, analyticsRequestKey, invalidDateRange]);

  const historyLoading =
    !invalidDateRange && historyResult.key !== requestKey;
  const historyError = invalidDateRange
    ? "End date must be on or after start date."
    : historyResult.key === requestKey
      ? historyResult.error
      : "";
  const redemptions = historyLoading ? [] : historyResult.redemptions;
  const pagination = historyLoading ? null : historyResult.pagination;
  const analyticsLoading =
    !invalidDateRange && analyticsResult.key !== analyticsRequestKey;
  const analyticsError = invalidDateRange
    ? "End date must be on or after start date."
    : analyticsResult.key === analyticsRequestKey
      ? analyticsResult.error
      : "";
  const analytics =
    analyticsResult.key === analyticsRequestKey
      ? analyticsResult.analytics
      : null;

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters(INITIAL_FILTERS);
    setRange(initialRange());
    setPage(1);
  };

  const openDetails = async (id) => {
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    setSelectedRedemption(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const response = await getCouponRedemption(id);
      if (detailRequestRef.current === requestId) {
        setSelectedRedemption(response.data.redemption);
      }
    } catch (error) {
      if (detailRequestRef.current === requestId) {
        setDetailError(error.message || "Unable to load redemption details.");
      }
    } finally {
      if (detailRequestRef.current === requestId) setDetailLoading(false);
    }
  };

  const closeDetails = () => {
    detailRequestRef.current += 1;
    setSelectedRedemption(null);
    setDetailError("");
    setDetailLoading(false);
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Coupon Redemptions"
          subtitle="Review successful coupon use and analyze discount performance."
          actions={
            <Badge tone="info">
              <TicketPercent className="h-3.5 w-3.5" />
              Admin only
            </Badge>
          }
        />

        <section className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Coupon code
              </span>
              <input
                aria-label="Coupon code"
                className={INPUT_CLASS}
                value={filters.couponCode}
                onChange={(event) => updateFilter("couponCode", event.target.value)}
                placeholder="e.g. SAVE10"
                maxLength={32}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Sale number
              </span>
              <input
                aria-label="Sale number"
                className={INPUT_CLASS}
                value={filters.saleNumber}
                onChange={(event) => updateFilter("saleNumber", event.target.value)}
                placeholder="e.g. SALE-20261211-0001"
                maxLength={80}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Cashier
              </span>
              <input
                aria-label="Cashier"
                className={INPUT_CLASS}
                value={filters.cashier}
                onChange={(event) => updateFilter("cashier", event.target.value)}
                placeholder="Cashier name"
                maxLength={80}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Customer
              </span>
              <input
                aria-label="Customer"
                className={INPUT_CLASS}
                value={filters.customer}
                onChange={(event) => updateFilter("customer", event.target.value)}
                placeholder="Customer name"
                maxLength={120}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                From date
              </span>
              <input
                aria-label="From date"
                className={INPUT_CLASS}
                type="date"
                value={range.dateFrom}
                onChange={(event) => {
                  setRange((current) => ({
                    ...current,
                    dateFrom: event.target.value
                  }));
                  setPage(1);
                }}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                To date
              </span>
              <input
                aria-label="To date"
                className={INPUT_CLASS}
                type="date"
                value={range.dateTo}
                onChange={(event) => {
                  setRange((current) => ({
                    ...current,
                    dateTo: event.target.value
                  }));
                  setPage(1);
                }}
              />
            </label>
            <div className="flex items-end sm:col-span-2">
              <Button variant="outline" className="w-full" onClick={clearFilters}>
                <X className="h-4 w-4" />
                Clear filters
              </Button>
            </div>
          </div>
        </section>

        {analyticsError ? (
          <ErrorState message={analyticsError} />
        ) : analyticsLoading ? (
          <LoadingState label="Loading coupon analytics..." />
        ) : analytics ? (
          <>
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <DashboardStatCard
                title="Coupons Created"
                value={String(analytics.summary.totalCouponsCreated)}
                subtitle="in selected date range"
                icon={TicketPercent}
                accent="indigo"
              />
              <DashboardStatCard
                title="Successful Redemptions"
                value={String(analytics.summary.totalRedemptions)}
                subtitle="completed sales"
                icon={ReceiptText}
                accent="violet"
              />
              <DashboardStatCard
                title="Discount Given"
                value={formatCurrency(analytics.summary.totalDiscount)}
                subtitle="actual coupon savings"
                icon={IndianRupee}
                accent="emerald"
              />
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
                  <h2 className="text-base font-semibold text-slate-900">
                    Most redeemed coupons
                  </h2>
                </div>
                {analytics.mostRedeemedCoupons.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-slate-500">
                    No coupon redemptions in this date range.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[460px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Coupon</th>
                          <th className="px-4 py-3">Redemptions</th>
                          <th className="px-4 py-3">Discount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analytics.mostRedeemedCoupons.map((coupon) => (
                          <tr key={coupon.couponId}>
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {coupon.couponCode}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {coupon.redemptionCount}
                            </td>
                            <td className="px-4 py-3 text-slate-600">
                              {formatCurrency(coupon.totalDiscount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Coupons with zero redemptions
                </h2>
                {analytics.zeroRedemptionCoupons.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">
                    Every coupon has been redeemed.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {analytics.zeroRedemptionCoupons.map((coupon) => (
                      <Badge key={coupon.couponId} tone="neutral">
                        {coupon.couponCode}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Coupon-wise performance
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Successful redemptions and actual discount totals for every coupon.
                </p>
              </div>
              {analytics.couponStats.length === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-500">
                  No coupon records are available.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Coupon</th>
                        <th className="px-4 py-3">Redemptions</th>
                        <th className="px-4 py-3">Total discount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.couponStats.map((coupon) => (
                        <tr key={coupon.couponId}>
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {coupon.couponCode}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {coupon.redemptionCount}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatCurrency(coupon.totalDiscount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}

        {historyError ? (
          <ErrorState
            message={historyError}
            onRetry={() => setRefreshKey((current) => current + 1)}
          />
        ) : historyLoading ? (
          <LoadingState label="Loading coupon redemption history..." />
        ) : redemptions.length === 0 ? (
          <EmptyState
            title="No coupon redemptions found"
            description="Try changing the filters or date range."
          />
        ) : (
          <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
            <div
              className="hidden overflow-x-auto lg:block"
              data-pagination-content="coupon-redemptions"
            >
              <table className="sm-table min-w-[900px]">
                <thead>
                  <tr>
                    <th>Coupon</th>
                    <th>Sale</th>
                    <th>Customer</th>
                    <th>Cashier</th>
                    <th>Discount</th>
                    <th>Redeemed</th>
                    <th className="text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {redemptions.map((redemption) => (
                    <tr key={redemption._id}>
                      <td className="font-semibold text-content">
                        {redemption.couponCode}
                      </td>
                      <td className="font-mono text-xs text-neutral-700">
                        {redemption.saleNumber}
                      </td>
                      <td className="text-neutral-600">
                        {redemption.customerName || "Walk-in Customer"}
                      </td>
                      <td className="text-neutral-600">
                        {redemption.cashierName}
                      </td>
                      <td className="font-medium text-success-700 tabular-nums">
                        {formatCurrency(redemption.discountAmount)}
                      </td>
                      <td className="whitespace-nowrap text-neutral-600">
                        {formatDate(redemption.redeemedAt)}
                      </td>
                      <td className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openDetails(redemption._id)}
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
              className="divide-y divide-neutral-100 lg:hidden"
              data-pagination-content="coupon-redemptions"
            >
              {redemptions.map((redemption) => (
                <article key={redemption._id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-content">{redemption.couponCode}</p>
                      <p className="font-mono text-xs text-content-muted">{redemption.saleNumber}</p>
                    </div>
                    <span className="text-sm font-semibold text-success-700 tabular-nums">
                      -{formatCurrency(redemption.discountAmount)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-muted">
                    <span>
                      {redemption.customerName || "Walk-in Customer"} · {redemption.cashierName}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openDetails(redemption._id)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Button>
                  </div>
                </article>
              ))}
            </div>

            <div className="px-4 pb-4">
              <Pagination
                page={pagination?.page || page}
                totalPages={pagination?.totalPages || 1}
                total={pagination?.total || 0}
                onPageChange={setPage}
                scopeId="coupon-redemptions"
                scrollKey={JSON.stringify([filters, range])}
              />
            </div>
          </section>
        )}
      </div>

      {(detailLoading || detailError || selectedRedemption) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-900/40 p-0 backdrop-blur-xs sm:items-center sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetails();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Coupon redemption details"
            className="max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-2xl border border-outline bg-surface p-5 shadow-overlay sm:rounded-card sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Redemption details
                </h2>
                {selectedRedemption && (
                  <p className="mt-1 text-sm text-slate-500">
                    {selectedRedemption.couponCode} · {selectedRedemption.saleNumber}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                aria-label="Close details"
                onClick={closeDetails}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {detailLoading ? (
              <LoadingState label="Loading redemption details..." />
            ) : detailError ? (
              <ErrorState message={detailError} />
            ) : selectedRedemption ? (
              <dl className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                {detailRows(selectedRedemption).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd className="mt-1 break-words font-medium text-slate-800">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </section>
        </div>
      )}
    </PageTransition>
  );
};
