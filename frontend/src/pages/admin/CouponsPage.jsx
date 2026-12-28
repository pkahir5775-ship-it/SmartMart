import { useCallback, useEffect, useState } from "react";
import { Edit2, Plus, Power, Search, Tag, Trash2 } from "lucide-react";
import {
  createCoupon,
  deleteCoupon,
  getCoupons,
  setCouponStatus,
  updateCoupon
} from "../../api/coupons.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { Input } from "../../components/common/Input";
import { LoadingState, TableSkeleton } from "../../components/common/LoadingState";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { Pagination } from "../../components/common/Pagination";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const emptyForm = {
  code: "",
  description: "",
  discountType: "percentage",
  discountValue: "",
  minPurchaseAmount: "",
  maxDiscount: "",
  startDate: "",
  expiryDate: "",
  usageLimit: "",
  isActive: true
};

const dateValue = (value) => (value ? new Date(value).toISOString().slice(0, 10) : "");

const formFromCoupon = (coupon) => ({
  ...emptyForm,
  code: coupon.code || "",
  description: coupon.description || "",
  discountType: coupon.discountType,
  discountValue: String(coupon.discountValue),
  minPurchaseAmount:
    coupon.minPurchaseAmount == null ? "" : String(coupon.minPurchaseAmount),
  maxDiscount: coupon.maxDiscount == null ? "" : String(coupon.maxDiscount),
  startDate: dateValue(coupon.startDate),
  expiryDate: dateValue(coupon.expiryDate),
  usageLimit: coupon.usageLimit == null ? "" : String(coupon.usageLimit),
  isActive: coupon.isActive
});

const buildPayload = (form) => ({
  ...form,
  code: form.code.trim().toUpperCase(),
  discountValue: Number(form.discountValue),
  minPurchaseAmount:
    form.minPurchaseAmount === "" ? null : Number(form.minPurchaseAmount),
  maxDiscount: form.maxDiscount === "" ? null : Number(form.maxDiscount),
  usageLimit: form.usageLimit === "" ? null : Number(form.usageLimit)
});

const getRequestErrorMessage = (requestError, fallback) =>
  requestError.errors?.find((item) => typeof item?.message === "string")?.message ||
  requestError.message ||
  fallback;

export const CouponsPage = () => {
  const [coupons, setCoupons] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dateError, setDateError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const debouncedSearch = useDebounce(search, 300);
  const refreshCoupons = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.COUPONS_CHANGED, DASHBOARD_EVENTS.COUPON_REDEMPTIONS_CHANGED],
    refreshCoupons,
  );

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await getCoupons({
        search: debouncedSearch,
        status,
        type,
        page,
        limit: 20
      });
      setCoupons(response.data.coupons || []);
      setPagination(response.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (requestError) {
      setError(getRequestErrorMessage(requestError, "Unable to load coupons."));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, status, type, page]);

  useEffect(() => {
    let active = true;
    getCoupons({
      search: debouncedSearch,
      status,
      type,
      page,
      limit: 20
    })
      .then((response) => {
        if (!active) return;
        setCoupons(response.data.coupons || []);
        setPagination(response.data.pagination || { page: 1, totalPages: 1, total: 0 });
        setError("");
      })
      .catch((requestError) => {
        if (active) {
          setError(getRequestErrorMessage(requestError, "Unable to load coupons."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, status, type, page, refreshKey]);

  const changeField = (event) => {
    const { name, value, type: inputType, checked } = event.target;
    const nextValue = inputType === "checkbox" ? checked : value;

    if (name === "startDate") {
      const expiryNeedsReset = form.expiryDate && nextValue > form.expiryDate;
      setDateError(
        expiryNeedsReset
          ? "Expiry date was cleared because it is earlier than the selected start date."
          : ""
      );
      setForm((current) => ({
        ...current,
        startDate: nextValue,
        expiryDate: expiryNeedsReset ? "" : current.expiryDate
      }));
      return;
    }

    if (name === "expiryDate") {
      setDateError(
        form.startDate && nextValue < form.startDate
          ? "Expiry date must be on or after the start date."
          : ""
      );
    }

    setForm((current) => ({
      ...current,
      [name]: nextValue
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = buildPayload(form);
      if (editingCoupon) {
        await updateCoupon(editingCoupon._id, payload);
        setNotice(`Coupon ${payload.code} updated.`);
      } else {
        await createCoupon(payload);
        setNotice(`Coupon ${payload.code} created.`);
      }
      setEditingCoupon(null);
      setForm(emptyForm);
      setDateError("");
      await loadCoupons();
    } catch (requestError) {
      setError(getRequestErrorMessage(requestError, "Unable to save coupon."));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (coupon) => {
    setError("");
    try {
      await setCouponStatus(coupon._id, !coupon.isActive);
      setNotice(`Coupon ${coupon.code} ${coupon.isActive ? "deactivated" : "activated"}.`);
      await loadCoupons();
    } catch (requestError) {
      setError(getRequestErrorMessage(requestError, "Unable to update coupon status."));
    }
  };

  const handleDelete = async () => {
    if (!confirmTarget) return;
    setConfirmLoading(true);
    setError("");
    try {
      await deleteCoupon(confirmTarget._id);
      setNotice(`Coupon ${confirmTarget.code} deleted.`);
      setConfirmTarget(null);
      await loadCoupons();
    } catch (requestError) {
      setError(getRequestErrorMessage(requestError, "Unable to delete coupon."));
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Coupons"
          subtitle="Create and manage promotional codes for POS checkout."
          actions={
            <Badge tone="info">
              <Tag className="h-3.5 w-3.5" />
              {pagination.total} total
            </Badge>
          }
        />

        {error && (
          <NoticeBanner
            tone="error"
            message={error}
            onDismiss={() => setError("")}
          />
        )}
        {!error && notice && (
          <NoticeBanner
            tone="success"
            message={notice}
            onDismiss={() => setNotice("")}
          />
        )}

        <section className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-content">
            {editingCoupon ? `Edit ${editingCoupon.code}` : "Create coupon"}
          </h2>
          <form onSubmit={handleSave} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Input
              id="couponCode"
              name="code"
              label="Coupon code"
              value={form.code}
              onChange={changeField}
              minLength={3}
              maxLength={32}
              pattern="[A-Za-z0-9_\-]+"
              required
              disabled={saving}
            />
            <Input
              id="couponDescription"
              name="description"
              label="Description"
              value={form.description}
              onChange={changeField}
              maxLength={300}
              disabled={saving}
            />
            <label className="min-w-0 space-y-1.5 text-xs font-medium text-content-muted">
              <span className="block">Discount type</span>
              <select
                name="discountType"
                value={form.discountType}
                onChange={changeField}
                disabled={saving}
                className="sm-input"
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </label>
            <Input
              id="couponValue"
              name="discountValue"
              label={form.discountType === "percentage" ? "Discount percentage" : "Discount amount"}
              type="number"
              min="0.01"
              max={form.discountType === "percentage" ? "100" : undefined}
              step="0.01"
              value={form.discountValue}
              onChange={changeField}
              required
              disabled={saving}
            />
            <Input
              id="couponMinimum"
              name="minPurchaseAmount"
              label="Minimum purchase amount (optional)"
              type="number"
              min="0"
              step="0.01"
              value={form.minPurchaseAmount}
              onChange={changeField}
              disabled={saving}
            />
            <Input
              id="couponMaximum"
              name="maxDiscount"
              label="Maximum discount (optional)"
              type="number"
              min="0.01"
              step="0.01"
              value={form.maxDiscount}
              onChange={changeField}
              disabled={saving}
            />
            <Input
              id="couponStart"
              name="startDate"
              label="Start date"
              type="date"
              value={form.startDate}
              onChange={changeField}
              required
              disabled={saving}
            />
            <Input
              id="couponExpiry"
              name="expiryDate"
              label="Expiry date"
              type="date"
              value={form.expiryDate}
              onChange={changeField}
              min={form.startDate || undefined}
              error={dateError}
              required
              disabled={saving}
            />
            <Input
              id="couponUsageLimit"
              name="usageLimit"
              label="Usage limit (blank for unlimited)"
              type="number"
              min="1"
              step="1"
              value={form.usageLimit}
              onChange={changeField}
              disabled={saving}
            />
            <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-content">
              <input
                type="checkbox"
                name="isActive"
                checked={form.isActive}
                onChange={changeField}
                disabled={saving}
                className="h-4 w-4 rounded border-outline accent-primary-600"
              />
              Active immediately
            </label>
            <div className="flex flex-wrap items-center gap-2 md:col-span-2 xl:col-span-3">
              <Button type="submit" disabled={saving}>
                <Plus className="h-4 w-4" />
                {saving ? "Saving…" : editingCoupon ? "Save changes" : "Create coupon"}
              </Button>
              {editingCoupon && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingCoupon(null);
                    setForm(emptyForm);
                    setDateError("");
                  }}
                  disabled={saving}
                >
                  Cancel edit
                </Button>
              )}
            </div>
          </form>
        </section>

        <section className="space-y-4 rounded-card border border-outline bg-surface p-4 shadow-card sm:p-6">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px]">
            <Input
              id="couponSearch"
              label="Search coupons"
              icon={Search}
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Code or description"
            />
            <label className="min-w-0 space-y-1.5 text-xs font-medium text-content-muted">
              <span className="block">Status</span>
              <select
                value={status}
                onChange={(event) => {
                  setPage(1);
                  setStatus(event.target.value);
                }}
                className="sm-input"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label className="min-w-0 space-y-1.5 text-xs font-medium text-content-muted">
              <span className="block">Type</span>
              <select
                value={type}
                onChange={(event) => {
                  setPage(1);
                  setType(event.target.value);
                }}
                className="sm-input"
              >
                <option value="all">All types</option>
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </label>
          </div>

          {loading ? (
            <>
              <div className="hidden lg:block">
                <TableSkeleton rows={5} columns={6} />
              </div>
              <div className="lg:hidden">
                <LoadingState label="Loading coupons..." />
              </div>
            </>
          ) : coupons.length === 0 ? (
            <EmptyState
              title="No coupons found"
              description="Create a coupon or adjust your search filters."
            />
          ) : (
            <>
              <div
                className="no-scrollbar hidden overflow-x-auto rounded-card border border-outline lg:block"
                data-pagination-content="coupons"
              >
                <table className="sm-table min-w-[850px]">
                  <thead>
                    <tr>
                      <th>Coupon</th>
                      <th>Discount</th>
                      <th>Validity</th>
                      <th>Usage</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coupons.map((coupon) => (
                      <tr key={coupon._id}>
                        <td>
                          <p className="font-semibold text-content">{coupon.code}</p>
                          <p className="mt-1 max-w-xs truncate text-xs text-content-muted">
                            {coupon.description || "No description"}
                          </p>
                          <p className="mt-1 text-[11px] text-neutral-400">
                            Created by {coupon.createdBy?.name || "Admin"}
                          </p>
                        </td>
                        <td>
                          {coupon.discountType === "percentage"
                            ? `${coupon.discountValue}%`
                            : formatCurrency(coupon.discountValue)}
                          {coupon.maxDiscount != null && (
                            <p className="mt-1 text-xs text-content-muted">
                              Max {formatCurrency(coupon.maxDiscount)}
                            </p>
                          )}
                        </td>
                        <td className="text-xs text-neutral-600">
                          {dateValue(coupon.startDate)} – {dateValue(coupon.expiryDate)}
                        </td>
                        <td className="text-neutral-600 tabular-nums">
                          {coupon.usageCount} / {coupon.usageLimit ?? "∞"}
                        </td>
                        <td>
                          <Badge tone={coupon.isActive ? "success" : "neutral"}>
                            {coupon.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              aria-label={`Edit ${coupon.code}`}
                              title="Edit coupon"
                              onClick={() => {
                                setEditingCoupon(coupon);
                                setForm(formFromCoupon(coupon));
                                setDateError("");
                              }}
                              className="sm-icon-btn hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`${coupon.isActive ? "Deactivate" : "Activate"} ${coupon.code}`}
                              title={coupon.isActive ? "Deactivate coupon" : "Activate coupon"}
                              onClick={() => handleToggleStatus(coupon)}
                              className="sm-icon-btn hover:border-warning-200 hover:bg-warning-50 hover:text-warning-700"
                            >
                              <Power className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${coupon.code}`}
                              title="Delete coupon"
                              onClick={() => setConfirmTarget(coupon)}
                              className="sm-icon-btn hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden"
                data-pagination-content="coupons"
              >
                {coupons.map((coupon) => (
                  <article
                    key={coupon._id}
                    className="sm-mobile-card flex min-w-0 flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-bold text-content">{coupon.code}</p>
                          <p className="mt-0.5 truncate text-xs text-content-muted">
                            {coupon.description || "No description"}
                          </p>
                        </div>
                        <Badge tone={coupon.isActive ? "success" : "neutral"}>
                          {coupon.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5 text-xs">
                        <div>
                          <p className="text-content-muted">Discount</p>
                          <p className="mt-0.5 font-semibold text-content">
                            {coupon.discountType === "percentage"
                              ? `${coupon.discountValue}%`
                              : formatCurrency(coupon.discountValue)}
                          </p>
                        </div>
                        <div>
                          <p className="text-content-muted">Usage</p>
                          <p className="mt-0.5 font-semibold text-content tabular-nums">
                            {coupon.usageCount} / {coupon.usageLimit ?? "∞"}
                          </p>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-content-muted">
                        Valid: {dateValue(coupon.startDate)} – {dateValue(coupon.expiryDate)}
                      </p>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-neutral-100 pt-3 sm:gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="px-2 text-[11px] sm:px-3 sm:text-xs"
                        onClick={() => {
                          setEditingCoupon(coupon);
                          setForm(formFromCoupon(coupon));
                          setDateError("");
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="px-2 text-[11px] sm:px-3 sm:text-xs"
                        onClick={() => handleToggleStatus(coupon)}
                      >
                        {coupon.isActive ? "Disable" : "Enable"}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        className="px-2 text-[11px] sm:px-3 sm:text-xs"
                        onClick={() => setConfirmTarget(coupon)}
                      >
                        Delete
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
          {!loading && (
            <Pagination
              page={pagination.page || page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={setPage}
              scopeId="coupons"
              scrollKey={JSON.stringify([search, status, type])}
            />
          )}
        </section>
      </div>
      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleDelete}
        title="Delete coupon"
        message={`Delete ${confirmTarget?.code || "this coupon"}? Existing sale receipts retain their coupon snapshots.`}
        confirmLabel="Delete coupon"
        loading={confirmLoading}
      />
    </PageTransition>
  );
};
