import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Phone, UserRound } from "lucide-react";
import {
  adjustCustomerLoyaltyPoints,
  getCustomerLoyaltyTransactions
} from "../../api/loyalty.api";
import { getCustomerPurchaseHistory } from "../../api/customers.api";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { Input } from "../common/Input";
import { LoadingState } from "../common/LoadingState";
import { Modal } from "../common/Modal";
import { NoticeBanner } from "../common/NoticeBanner";
import { Pagination } from "../common/Pagination";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const PAGE_LIMIT = 10;

export const CustomerHistoryModal = ({ customerId, onClose }) => {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loadedKey, setLoadedKey] = useState("");
  const [errorKey, setErrorKey] = useState("");
  const [loyaltyData, setLoyaltyData] = useState(null);
  const [loyaltyPage, setLoyaltyPage] = useState(1);
  const [loyaltyLoading, setLoyaltyLoading] = useState(true);
  const [loyaltyError, setLoyaltyError] = useState("");
  const [loyaltyRefresh, setLoyaltyRefresh] = useState(0);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [adjustmentPoints, setAdjustmentPoints] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [adjustmentError, setAdjustmentError] = useState("");
  const [adjustmentNotice, setAdjustmentNotice] = useState("");
  const requestKey = `${customerId || ""}:${page}`;
  const refreshHistory = useCallback(() => {
    setHistoryRefresh((current) => current + 1);
    setLoyaltyRefresh((current) => current + 1);
  }, []);
  useDashboardSync(
    customerId
      ? [
          DASHBOARD_EVENTS.CUSTOMERS_CHANGED,
          DASHBOARD_EVENTS.SALES_CHANGED,
          DASHBOARD_EVENTS.SALES_RETURNS_CHANGED,
          DASHBOARD_EVENTS.LOYALTY_CHANGED,
        ]
      : [],
    refreshHistory,
  );

  useEffect(() => {
    if (!customerId) return undefined;
    let active = true;
    getCustomerPurchaseHistory(customerId, { page, limit: PAGE_LIMIT })
      .then((response) => {
        if (active) {
          setData(response.data);
          setError("");
          setLoadedKey(requestKey);
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to load purchase history.");
          setErrorKey(requestKey);
        }
      });
    return () => {
      active = false;
    };
  }, [customerId, page, requestKey, historyRefresh]);

  useEffect(() => {
    if (!customerId) return undefined;
    let active = true;
    getCustomerLoyaltyTransactions(customerId, {
      page: loyaltyPage,
      limit: PAGE_LIMIT
    })
      .then((response) => {
        if (active) {
          setLoyaltyData(response.data);
          setLoyaltyError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setLoyaltyError(
            requestError.message || "Unable to load loyalty history."
          );
        }
      })
      .finally(() => {
        if (active) setLoyaltyLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId, loyaltyPage, loyaltyRefresh]);

  const submitAdjustment = async (event) => {
    event.preventDefault();
    const points = Number(adjustmentPoints);
    if (!Number.isSafeInteger(points) || points === 0 || !adjustmentReason.trim()) {
      setAdjustmentError("Enter a non-zero whole number of points and a reason.");
      return;
    }
    setAdjusting(true);
    setAdjustmentError("");
    setAdjustmentNotice("");
    try {
      await adjustCustomerLoyaltyPoints(customerId, {
        points,
        reason: adjustmentReason.trim()
      });
      setAdjustmentPoints("");
      setAdjustmentReason("");
      setAdjustmentNotice("Loyalty points adjusted and recorded.");
      setLoyaltyLoading(true);
      setLoyaltyRefresh((value) => value + 1);
    } catch (requestError) {
      setAdjustmentError(
        requestError.message || "Unable to adjust loyalty points."
      );
    } finally {
      setAdjusting(false);
    }
  };

  const close = () => {
    setPage(1);
    setLoyaltyPage(1);
    setData(null);
    setLoyaltyData(null);
    setError("");
    onClose();
  };

  return (
    <Modal
      isOpen={Boolean(customerId)}
      onClose={close}
      title="Customer & Purchase History"
      maxWidth="max-w-3xl"
    >
      {loadedKey !== requestKey && errorKey !== requestKey ? (
        <LoadingState label="Loading customer purchase history..." />
        ) : errorKey === requestKey ? (
        <ErrorState message={error} />
        ) : data ? (
        <div className="space-y-5">
          <section className="rounded-card border border-outline bg-surface-muted/70 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700">
                <UserRound className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-content">{data.customer.name}</h3>
                  <Badge tone={data.customer.isActive ? "success" : "neutral"}>
                    {data.customer.isActive ? "Active" : "Archived"}
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-content-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-neutral-400" />
                    {data.customer.mobile}
                  </span>
                  {data.customer.email && (
                    <span className="inline-flex items-center gap-1.5 break-all">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                      {data.customer.email}
                    </span>
                  )}
                  {data.customer.address && (
                    <span className="basis-full text-content-muted">
                      {data.customer.address}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Completed purchases</p>
              <p className="mt-1 text-lg font-bold text-content tabular-nums">
                {data.summary.totalPurchases}
              </p>
            </div>
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Purchase total</p>
              <p className="mt-1 text-lg font-bold text-primary-700 tabular-nums">
                {formatCurrency(data.summary.totalAmount)}
              </p>
            </div>
          </section>

          <section className="space-y-4 rounded-card border border-warning-200 bg-warning-50/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-content">
                  Loyalty balance
                </h3>
                <p className="mt-1 text-xs text-content-muted">
                  {Number(
                    loyaltyData?.customer?.loyaltyPointsBalance ??
                      data.customer.loyaltyPointsBalance
                  ) || 0}{" "}
                  points available
                </p>
              </div>
              <p className="text-xs text-content-muted tabular-nums">
                Earned: {Number(loyaltyData?.customer?.loyaltyPointsEarnedTotal) || 0}
                {" · "}
                Redeemed: {Number(loyaltyData?.customer?.loyaltyPointsRedeemedTotal) || 0}
              </p>
            </div>

            <form onSubmit={submitAdjustment} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <Input
                id="loyaltyAdjustmentPoints"
                label="Adjust points (+ / -)"
                type="number"
                step="1"
                value={adjustmentPoints}
                onChange={(event) => setAdjustmentPoints(event.target.value)}
                disabled={adjusting}
                required
              />
              <Input
                id="loyaltyAdjustmentReason"
                label="Reason"
                value={adjustmentReason}
                onChange={(event) => setAdjustmentReason(event.target.value)}
                maxLength={250}
                disabled={adjusting}
                required
              />
              <Button type="submit" size="sm" disabled={adjusting} className="w-full sm:w-auto">
                {adjusting ? "Saving…" : "Adjust"}
              </Button>
            </form>
            {adjustmentError && (
              <NoticeBanner tone="error" message={adjustmentError} />
            )}
            {adjustmentNotice && (
              <NoticeBanner tone="success" message={adjustmentNotice} />
            )}

            <div className="border-t border-warning-200 pt-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-content-muted">
                Loyalty transaction history
              </h4>
              {loyaltyLoading ? (
                <LoadingState label="Loading loyalty transactions..." />
              ) : loyaltyError ? (
                <ErrorState message={loyaltyError} />
              ) : loyaltyData?.transactions?.length ? (
                <>
                  <ul
                    className="space-y-2"
                    data-pagination-content="customer-loyalty-history"
                  >
                    {loyaltyData.transactions.map((transaction) => (
                      <li
                        key={transaction._id}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-control bg-surface/90 px-3 py-2 text-xs"
                      >
                        <span>
                          <span className="font-semibold capitalize text-content">
                            {transaction.type}
                          </span>
                          <span className="ml-2 text-content-muted">
                            {transaction.reason || transaction.sourceNumber || "Loyalty points"}
                          </span>
                          <span className="mt-1 block text-neutral-400">
                            {formatDateTime(transaction.createdAt)}
                          </span>
                        </span>
                        <span className="text-right tabular-nums">
                          <span className={transaction.points < 0 ? "font-semibold text-danger-700" : "font-semibold text-success-700"}>
                            {transaction.points > 0 ? "+" : ""}
                            {transaction.points}
                          </span>
                          <span className="mt-1 block text-content-muted">
                            Balance {transaction.balanceAfter}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {loyaltyData.pagination.totalPages > 1 && (
                    <div className="mt-3">
                      <Pagination
                        page={loyaltyData.pagination.page}
                        totalPages={loyaltyData.pagination.totalPages}
                        total={loyaltyData.pagination.total}
                        onPageChange={(nextPage) => {
                          setLoyaltyLoading(true);
                          setLoyaltyPage(nextPage);
                        }}
                        scopeId="customer-loyalty-history"
                        scrollKey={customerId}
                      />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-content-muted">No loyalty transactions yet.</p>
              )}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-content">
              Purchase history
            </h3>
            {data.sales.length === 0 ? (
              <EmptyState
                title="No purchases yet"
                description="Completed sales for this customer will appear here."
              />
            ) : (
              <div
                className="space-y-3"
                data-pagination-content="customer-purchase-history"
              >
                {data.sales.map((sale) => (
                  <article
                    key={sale._id}
                    className="rounded-card border border-outline p-3 sm:p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <Link
                          to={`/sales/${sale._id}`}
                          onClick={close}
                          className="font-mono text-sm font-semibold text-primary-700 hover:underline"
                        >
                          {sale.saleNumber}
                        </Link>
                        <p className="mt-0.5 text-xs text-content-muted">
                          Invoice · {formatDateTime(sale.saleDate)}
                        </p>
                      </div>
                      <p className="font-semibold text-content tabular-nums">
                        {formatCurrency(sale.totalAmount)}
                      </p>
                    </div>
                    <ul className="mt-3 space-y-1 border-t border-outline pt-2 text-xs text-content-muted">
                      {sale.items.map((item, index) => (
                        <li
                          key={`${item.sku}-${index}`}
                          className="flex flex-wrap justify-between gap-x-3"
                        >
                          <span>
                            {item.productName}
                            {item.sku ? ` · ${item.sku}` : ""} × {item.quantity}
                          </span>
                          <span>{formatCurrency(item.lineTotal)}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            )}
            {data.pagination.totalPages > 1 && (
              <div className="mt-4">
                <Pagination
                  page={data.pagination.page}
                  totalPages={data.pagination.totalPages}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  scopeId="customer-purchase-history"
                  scrollKey={customerId}
                />
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Modal>
  );
};
