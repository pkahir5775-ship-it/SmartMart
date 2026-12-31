import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Download,
  FileSpreadsheet,
  Layers3,
  LoaderCircle,
  PackageCheck,
  PackageSearch,
  RefreshCw,
  Scale,
  TriangleAlert,
} from "lucide-react";
import { getCategories } from "../../api/category.api";
import {
  getStockValuationPdf,
  getStockValuationReport,
} from "../../api/inventory.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  DashboardSkeleton,
  LoadingState,
  TableSkeleton,
} from "../../components/common/LoadingState";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const INPUT_CLASS = "sm-input";

const stickyTh = "sm-table-sticky";

const DEFAULT_FILTERS = {
  search: "",
  categoryId: "",
  stockStatus: "all",
  batchStatus: "all",
};

const formatNumber = (value) => Number(value || 0).toLocaleString("en-IN");
const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(
        new Date(value),
      )
    : "No expiry";
const formatMoney = (value) => (value == null ? "—" : formatCurrency(value));

const statusTone = (status) => {
  if (status === "near_expiry" || status === "low_stock") return "warning";
  if (status === "expired" || status === "out_of_stock") return "danger";
  if (status === "active" || status === "in_stock") return "success";
  return "neutral";
};

const displayStatus = (status = "") =>
  status
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const downloadBlob = (blob, filename) => {
  let url;
  let anchor;
  try {
    url = window.URL.createObjectURL(blob);
    anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor?.remove();
    if (url && typeof window.URL.revokeObjectURL === "function") {
      window.URL.revokeObjectURL(url);
    }
  }
};

const SummaryCard = ({ icon: Icon, label, value, note, tone = "indigo" }) => {
  const tones = {
    indigo: "bg-primary-50 text-primary-700 ring-1 ring-primary-200/70",
    emerald: "bg-success-50 text-success-700 ring-1 ring-success-200/70",
    amber: "bg-warning-50 text-warning-700 ring-1 ring-warning-200/70",
    rose: "bg-danger-50 text-danger-700 ring-1 ring-danger-200/70",
    slate: "bg-surface-muted text-content-muted ring-1 ring-outline",
  };
  return (
    <article className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-content-muted">{label}</p>
          <p className="mt-2 break-words text-xl font-bold tracking-tight text-content tabular-nums sm:text-2xl">
            {value}
          </p>
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
        >
          <Icon className="h-5 w-5" />
        </span>
      </div>
      {note && (
        <p className="mt-2 text-[11px] leading-relaxed text-content-muted">
          {note}
        </p>
      )}
    </article>
  );
};

export const StockValuationPage = () => {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [productPage, setProductPage] = useState(1);
  const [batchPage, setBatchPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [categoriesRefreshKey, setCategoriesRefreshKey] = useState(0);
  const [categoryState, setCategoryState] = useState({
    categories: [],
    error: "",
  });
  const [result, setResult] = useState({ key: "", report: null, error: "" });
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState("");

  const query = useMemo(
    () => ({
      ...filters,
      productPage,
      batchPage,
      limit: 20,
    }),
    [batchPage, filters, productPage],
  );
  const requestKey = `${JSON.stringify(query)}:${refreshKey}`;
  const refreshValuation = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  const refreshCategories = useCallback(() => {
    setRefreshKey((current) => current + 1);
    setCategoriesRefreshKey((current) => current + 1);
  }, []);
  useDashboardSync([DASHBOARD_EVENTS.INVENTORY_CHANGED], refreshValuation);
  useDashboardSync([DASHBOARD_EVENTS.PRODUCTS_CHANGED], refreshValuation);
  useDashboardSync([DASHBOARD_EVENTS.CATEGORIES_CHANGED], refreshCategories);

  useEffect(() => {
    let active = true;
    getCategories({ isActive: "all", page: 1, limit: 100 })
      .then((response) => {
        if (active) {
          setCategoryState({
            categories: response.data.categories || [],
            error: "",
          });
        }
      })
      .catch((error) => {
        if (active) {
          setCategoryState({
            categories: [],
            error: error.message || "Unable to load categories.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [categoriesRefreshKey]);

  useEffect(() => {
    let active = true;
    getStockValuationReport(query)
      .then((response) => {
        if (active) {
          setResult({
            key: requestKey,
            report: response.data,
            error: "",
          });
        }
      })
      .catch((error) => {
        if (active) {
          setResult({
            key: requestKey,
            report: null,
            error:
              error.message || "Unable to load the stock valuation report.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [query, requestKey]);

  const report = result.key === requestKey ? result.report : null;
  const loading = result.key !== requestKey;
  const error = result.key === requestKey ? result.error : "";
  const summary = report?.summary || {};
  const products = report?.products || [];
  const batches = report?.batches || [];
  const productPagination = report?.pagination?.products;
  const batchPagination = report?.pagination?.batches;
  const canExport = Boolean(report && !loading && !error);

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setProductPage(1);
    setBatchPage(1);
    setExportError("");
  };

  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setProductPage(1);
    setBatchPage(1);
    setExportError("");
  };

  const exportFilename = (extension) =>
    `SmartMart-Stock-Valuation-${new Date().toISOString().slice(0, 10)}.${extension}`;

  const exportExcel = async () => {
    if (!canExport || exportingExcel || exportingPdf) return;
    setExportError("");
    setExportingExcel(true);
    try {
      const response = await getStockValuationReport({
        ...filters,
        productPage: 1,
        batchPage: 1,
        limit: 100,
        exportAll: "true",
      });
      const { createStockValuationWorkbook } = await import(
        "../../utils/stockValuationExcel.js"
      );
      const buffer = await createStockValuationWorkbook(response.data);
      downloadBlob(
        new Blob([buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        exportFilename("xlsx"),
      );
    } catch (error) {
      setExportError(
        error.message || "Unable to export the stock valuation report.",
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const exportPdf = async () => {
    if (!canExport || exportingExcel || exportingPdf) return;
    setExportError("");
    setExportingPdf(true);
    try {
      const blob = await getStockValuationPdf(filters);
      if (!blob || blob.type !== "application/pdf") {
        throw new Error("The server returned an invalid stock valuation PDF.");
      }
      downloadBlob(blob, exportFilename("pdf"));
    } catch (error) {
      setExportError(
        error.message || "Unable to download the stock valuation PDF.",
      );
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Stock Valuation Report"
          subtitle="On-hand inventory valued from recorded purchase costs and remaining batches."
          actions={
            <>
              <Badge tone="info">
                <Scale className="h-3.5 w-3.5" />
                Admin / Store Manager
              </Badge>
              <Button
                variant="outline"
                size="sm"
                disabled={!canExport || exportingExcel || exportingPdf}
                onClick={exportExcel}
              >
                {exportingExcel ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                {exportingExcel ? "Preparing..." : "Excel (.xlsx)"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!canExport || exportingExcel || exportingPdf}
                onClick={exportPdf}
              >
                {exportingPdf ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {exportingPdf ? "Preparing..." : "PDF"}
              </Button>
            </>
          }
        >
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-neutral-100 pt-3 text-[11px] text-content-muted">
            <span>
              Near-expiry window: {report?.expiryAlertDays ?? 30} days
            </span>
            <span className="hidden text-neutral-300 sm:inline">•</span>
            <span>Depleted batches are excluded from valuation.</span>
            {report?.generatedAt && (
              <>
                <span className="hidden text-neutral-300 sm:inline">•</span>
                <span>
                  Generated{" "}
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(report.generatedAt))}
                </span>
              </>
            )}
          </div>
        </PageBanner>

        <section className="sm-filter-bar">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(200px,1.5fr)_repeat(3,minmax(130px,1fr))_auto]">
            <label className="text-xs font-semibold text-content-muted">
              Product / SKU / batch search
              <span className="relative mt-1.5 block">
                <PackageSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  aria-label="Product, SKU, barcode, or batch search"
                  className={`${INPUT_CLASS} pl-9`}
                  placeholder="Search name, SKU, barcode, batch..."
                  value={filters.search}
                  onChange={(event) =>
                    updateFilter("search", event.target.value)
                  }
                />
              </span>
            </label>
            <label className="text-xs font-semibold text-content-muted">
              Category
              <select
                aria-label="Category"
                className={`${INPUT_CLASS} mt-1.5`}
                value={filters.categoryId}
                onChange={(event) =>
                  updateFilter("categoryId", event.target.value)
                }
              >
                <option value="">All categories</option>
                {categoryState.categories.map((category) => (
                  <option key={category._id} value={category._id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-content-muted">
              Stock status
              <select
                aria-label="Stock status"
                className={`${INPUT_CLASS} mt-1.5`}
                value={filters.stockStatus}
                onChange={(event) =>
                  updateFilter("stockStatus", event.target.value)
                }
              >
                <option value="all">All stock</option>
                <option value="in_stock">In stock</option>
                <option value="low_stock">Low stock</option>
                <option value="out_of_stock">Out of stock</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-content-muted">
              Batch status
              <select
                aria-label="Batch status"
                className={`${INPUT_CLASS} mt-1.5`}
                value={filters.batchStatus}
                onChange={(event) =>
                  updateFilter("batchStatus", event.target.value)
                }
              >
                <option value="all">All batches</option>
                <option value="active">Active</option>
                <option value="near_expiry">Near expiry</option>
                <option value="expired">Expired</option>
                <option value="depleted">Depleted</option>
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button
                variant="outline"
                className="h-11"
                onClick={() => setRefreshKey((key) => key + 1)}
                aria-label="Refresh report"
                title="Refresh report"
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="h-11 whitespace-nowrap"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            </div>
          </div>
          {categoryState.error && (
            <NoticeBanner
              tone="warning"
              message={`Category filter unavailable: ${categoryState.error}`}
              className="mt-3"
            />
          )}
          {exportError && (
            <NoticeBanner
              tone="error"
              message={exportError}
              onDismiss={() => setExportError("")}
              className="mt-3"
            />
          )}
        </section>

        {loading ? (
          <div className="space-y-5" aria-label="Calculating stock valuation...">
            <DashboardSkeleton cards={6} />
            <div className="hidden lg:block">
              <TableSkeleton rows={6} columns={9} />
            </div>
            <div className="lg:hidden">
              <LoadingState label="Calculating stock valuation..." />
            </div>
          </div>
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => setRefreshKey((key) => key + 1)}
          />
        ) : report ? (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <SummaryCard
                icon={Boxes}
                label="Total stock quantity"
                value={`${formatNumber(summary.totalStockQuantity)} units`}
                note="Includes remaining expired stock; depleted batches are excluded."
                tone="indigo"
              />
              <SummaryCard
                icon={Scale}
                label="Known stock valuation"
                value={formatCurrency(summary.totalStockValuation)}
                note={
                  summary.unvaluedStockQuantity > 0
                    ? `${formatNumber(summary.unvaluedStockQuantity)} units have no usable cost recorded.`
                    : "Based on saved batch costs, or product cost when no batch exists."
                }
                tone="emerald"
              />
              <SummaryCard
                icon={PackageCheck}
                label="Products / active"
                value={`${formatNumber(summary.totalProducts)} / ${formatNumber(summary.activeProducts)}`}
                note="Product count respects the selected filters."
                tone="slate"
              />
              <SummaryCard
                icon={TriangleAlert}
                label="Low-stock products"
                value={formatNumber(summary.lowStockProducts)}
                note="Uses the existing product stock threshold."
                tone="amber"
              />
              <SummaryCard
                icon={Layers3}
                label="Near-expiry stock value"
                value={formatCurrency(summary.nearExpiryStockValue)}
                note={`Expiry within ${report.expiryAlertDays} days.`}
                tone="amber"
              />
              <SummaryCard
                icon={AlertTriangle}
                label="Expired stock value"
                value={formatCurrency(summary.expiredStockValue)}
                note="Shown separately; still included in total on-hand valuation."
                tone="rose"
              />
            </section>

            {summary.unvaluedStockQuantity > 0 && (
              <div className="flex items-start gap-2 rounded-card border border-warning-200 bg-warning-50 px-4 py-3 text-xs leading-relaxed text-warning-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-700" />
                <span>
                  Valuation is partial:{" "}
                  {formatNumber(summary.unvaluedStockQuantity)} stock units do
                  not have a usable saved purchase cost. These units are
                  excluded from the known valuation total, not estimated.
                </span>
              </div>
            )}

            <section
              className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5"
              data-pagination-content="valuation-products"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-content">
                    Product-wise valuation
                  </h2>
                  <p className="mt-1 text-xs text-content-muted">
                    Product stock status follows the existing aggregate stock
                    threshold.
                  </p>
                </div>
                <Badge tone="info">
                  {productPagination?.total || 0} products
                </Badge>
              </div>
              {products.length === 0 ? (
                <EmptyState
                  icon={PackageSearch}
                  title="No products match these filters"
                  description="Try clearing one or more filters to view the valuation report."
                />
              ) : (
                <>
                  {/* Desktop table (scroll container for the sticky header) */}
                  <div className="sm-table-wrap hidden max-h-[70vh] overflow-auto lg:block">
                    <table className="sm-table min-w-[1050px] text-xs">
                      <thead>
                        <tr>
                          <th className={stickyTh}>Product</th>
                          <th className={stickyTh}>SKU / Barcode</th>
                          <th className={stickyTh}>Category</th>
                          <th className={`${stickyTh} text-right`}>
                            Available qty
                          </th>
                          <th className={`${stickyTh} text-right`}>
                            Purchase cost / unit
                          </th>
                          <th className={`${stickyTh} text-right`}>
                            Known stock value
                          </th>
                          <th className={`${stickyTh} text-right`}>
                            Selling price
                          </th>
                          <th className={`${stickyTh} text-right`}>
                            Potential sales value
                          </th>
                          <th className={stickyTh}>Stock status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((product) => (
                          <tr key={product._id}>
                            <td>
                              <p className="font-semibold text-content">
                                {product.name}
                              </p>
                              {product.unvaluedStockQuantity > 0 && (
                                <span className="mt-1 block text-[10px] text-warning-700">
                                  Cost missing for{" "}
                                  {formatNumber(product.unvaluedStockQuantity)}{" "}
                                  units
                                </span>
                              )}
                            </td>
                            <td className="text-neutral-600">
                              <span className="block font-mono font-medium">
                                {product.sku || "—"}
                              </span>
                              <span className="block text-[10px] text-neutral-400">
                                {product.barcode || "—"}
                              </span>
                            </td>
                            <td className="text-neutral-600">
                              {product.categoryName || "—"}
                            </td>
                            <td className="text-right tabular-nums text-neutral-700">
                              {formatNumber(product.availableStockQuantity)}
                            </td>
                            <td
                              className="text-right tabular-nums text-neutral-700"
                              title={
                                product.costSource === "product_cost"
                                  ? "Recorded product cost used because this product has no batch records."
                                  : product.costSource === "batch_snapshots"
                                    ? "Weighted average of recorded batch purchase costs."
                                    : "No usable purchase cost is recorded."
                              }
                            >
                              {formatMoney(product.purchaseCostPerUnit)}
                              {product.costSource === "product_cost" && (
                                <span className="block text-[10px] text-neutral-400">
                                  Product cost
                                </span>
                              )}
                            </td>
                            <td className="text-right font-semibold tabular-nums text-content">
                              {formatCurrency(product.totalStockValuation)}
                            </td>
                            <td className="text-right tabular-nums text-neutral-700">
                              {formatCurrency(product.sellingPrice)}
                            </td>
                            <td className="text-right tabular-nums text-neutral-700">
                              {formatCurrency(product.potentialSellingValue)}
                            </td>
                            <td>
                              <Badge tone={statusTone(product.stockStatus)}>
                                {displayStatus(product.stockStatus)}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
                    {products.map((product) => (
                      <article
                        key={product._id}
                        className="sm-mobile-card text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-content">
                              {product.name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-content-muted">
                              {product.sku || "—"} ·{" "}
                              {product.categoryName || "—"}
                            </p>
                          </div>
                          <Badge tone={statusTone(product.stockStatus)}>
                            {displayStatus(product.stockStatus)}
                          </Badge>
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5">
                          <div>
                            <dt className="text-content-muted">Available</dt>
                            <dd className="mt-0.5 font-semibold text-content tabular-nums">
                              {formatNumber(product.availableStockQuantity)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Stock Value</dt>
                            <dd className="mt-0.5 font-semibold text-content tabular-nums">
                              {formatCurrency(product.totalStockValuation)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Cost / Unit</dt>
                            <dd className="mt-0.5 text-neutral-700 tabular-nums">
                              {formatMoney(product.purchaseCostPerUnit)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">
                              Potential Sales
                            </dt>
                            <dd className="mt-0.5 text-neutral-700 tabular-nums">
                              {formatCurrency(product.potentialSellingValue)}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>
                  <Pagination
                    page={productPagination?.page || 1}
                    totalPages={productPagination?.totalPages || 1}
                    total={productPagination?.total || 0}
                    onPageChange={setProductPage}
                    scopeId="valuation-products"
                    scrollBehavior="smooth"
                  />
                </>
              )}
            </section>

            <section
              className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5"
              data-pagination-content="valuation-batches"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-content">
                    Batch-wise valuation
                  </h2>
                  <p className="mt-1 text-xs text-content-muted">
                    Batch values use saved purchase-cost snapshots. Missing
                    costs are not estimated.
                  </p>
                </div>
                <Badge tone="info">{batchPagination?.total || 0} batches</Badge>
              </div>
              {batches.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="No batches match these filters"
                  description="Batches with zero stock are shown as depleted when present."
                />
              ) : (
                <>
                  {/* Desktop table (scroll container for the sticky header) */}
                  <div
                    className="sm-table-wrap hidden max-h-[70vh] overflow-auto lg:block"
                  >
                    <table className="sm-table min-w-[1000px] text-xs">
                      <thead>
                        <tr>
                          <th className={stickyTh}>Product</th>
                          <th className={stickyTh}>SKU / Barcode</th>
                          <th className={stickyTh}>Batch number</th>
                          <th className={`${stickyTh} text-right`}>
                            Remaining qty
                          </th>
                          <th className={`${stickyTh} text-right`}>
                            Purchase cost / unit
                          </th>
                          <th className={`${stickyTh} text-right`}>
                            Batch value
                          </th>
                          <th className={stickyTh}>Expiry date</th>
                          <th className={stickyTh}>Batch status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batches.map((batch) => (
                          <tr key={batch._id}>
                            <td className="font-semibold text-content">
                              {batch.productName}
                              <span className="block font-normal text-[10px] text-content-muted">
                                {batch.categoryName || "Uncategorized"}
                              </span>
                            </td>
                            <td className="text-neutral-600">
                              <span className="block font-mono font-medium">
                                {batch.sku || "—"}
                              </span>
                              <span className="block text-[10px] text-neutral-400">
                                {batch.barcode || "—"}
                              </span>
                            </td>
                            <td className="font-mono font-medium text-neutral-700">
                              {batch.batchNo}
                            </td>
                            <td className="text-right tabular-nums text-neutral-700">
                              {formatNumber(batch.remainingQuantity)}
                            </td>
                            <td className="text-right tabular-nums text-neutral-700">
                              {formatMoney(batch.purchaseCostPerUnit)}
                            </td>
                            <td className="text-right font-semibold tabular-nums text-content">
                              {formatMoney(batch.batchValue)}
                              {batch.costMissing && (
                                <span className="block text-[10px] font-normal text-warning-700">
                                  Missing cost
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap text-neutral-600">
                              {formatDate(batch.expiryDate)}
                            </td>
                            <td>
                              <Badge tone={statusTone(batch.status)}>
                                {displayStatus(batch.status)}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div
                    className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden"
                  >
                    {batches.map((batch) => (
                      <article
                        key={batch._id}
                        className="sm-mobile-card text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-content">
                              {batch.productName}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-content-muted">
                              Batch {batch.batchNo} · {batch.sku || "—"}
                            </p>
                          </div>
                          <Badge tone={statusTone(batch.status)}>
                            {displayStatus(batch.status)}
                          </Badge>
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5">
                          <div>
                            <dt className="text-content-muted">Remaining</dt>
                            <dd className="mt-0.5 font-semibold text-content tabular-nums">
                              {formatNumber(batch.remainingQuantity)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Batch Value</dt>
                            <dd className="mt-0.5 font-semibold text-content tabular-nums">
                              {formatMoney(batch.batchValue)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Cost / Unit</dt>
                            <dd className="mt-0.5 text-neutral-700 tabular-nums">
                              {formatMoney(batch.purchaseCostPerUnit)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Expiry</dt>
                            <dd className="mt-0.5 text-neutral-700">
                              {formatDate(batch.expiryDate)}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>
                  <Pagination
                    page={batchPagination?.page || 1}
                    totalPages={batchPagination?.totalPages || 1}
                    total={batchPagination?.total || 0}
                    onPageChange={setBatchPage}
                    scopeId="valuation-batches"
                    scrollBehavior="smooth"
                  />
                </>
              )}
            </section>
          </>
        ) : (
          <EmptyState
            icon={Boxes}
            title="Stock valuation is unavailable"
            description="Refresh the report or clear filters to try again."
          />
        )}
      </div>
    </PageTransition>
  );
};

export default StockValuationPage;
