import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { getStockMovements } from "../../api/inventory.api";
import { useDebounce } from "../../hooks/useDebounce";
import { formatDate } from "../../utils/formatDate";
import { Badge } from "../common/Badge";
import { Select } from "../common/Select";
import { LoadingState, TableSkeleton } from "../common/LoadingState";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { Pagination } from "../common/Pagination";

const MOVEMENT_FILTER_OPTIONS = [
  { value: "all", label: "All Movement Types" },
  { value: "stock_in", label: "Stock In" },
  { value: "stock_out", label: "Stock Out" },
  { value: "adjustment", label: "Adjustment" },
  { value: "purchase_receipt", label: "Purchase Receipt" },
  { value: "sale", label: "Sale" },
  { value: "return", label: "Return" },
  { value: "damaged", label: "Damaged Stock" },
  { value: "expired", label: "Expired Stock" }
];

const MOVEMENT_TONES = {
  stock_in: "success",
  purchase_receipt: "success",
  return: "info",
  adjustment: "info",
  stock_out: "warning",
  sale: "neutral",
  damaged: "danger",
  expired: "danger"
};

export const StockMovementHistory = ({ refreshKey = 0 }) => {
  const [movements, setMovements] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState("");
  const [movementType, setMovementType] = useState("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const debouncedSearch = useDebounce(search, 300);

  useEffect(() => {
    let active = true;
    getStockMovements({
      search: debouncedSearch,
      movementType,
      page,
      limit: 12
    })
      .then((res) => {
        if (!active) return;
        setMovements(res.data.movements || []);
        setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load stock movements.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, movementType, page, refreshKey]);

  return (
    <div>
      <div className="sm-filter-bar mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="group relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by product, SKU, reason, or batch..."
            className="sm-input pl-10"
          />
        </div>

        <div className="w-full sm:w-52">
          <Select
            aria-label="Filter movement type"
            value={movementType}
            onChange={(e) => {
              setMovementType(e.target.value);
              setPage(1);
            }}
            options={MOVEMENT_FILTER_OPTIONS}
          />
        </div>
      </div>

      {loading ? (
        <>
          <div className="hidden lg:block">
            <TableSkeleton rows={6} columns={7} />
          </div>
          <div className="lg:hidden">
            <LoadingState label="Loading movement history..." />
          </div>
        </>
      ) : error ? (
        <ErrorState message={error} />
      ) : movements.length === 0 ? (
        <EmptyState
          title="No stock movements yet"
          description="Stock additions, deductions, and audit adjustments will appear here."
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div
            className="sm-table-wrap hidden lg:block"
            data-pagination-content="stock-movements"
          >
            <table className="sm-table">
              <thead>
                <tr>
                  <th className="pl-5">Product</th>
                  <th>Type</th>
                  <th className="text-right">Qty</th>
                  <th className="text-center">Prev → New</th>
                  <th>Reason / Ref</th>
                  <th>User</th>
                  <th className="pr-5 text-right">Date</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m._id}>
                    <td className="pl-5">
                      <p className="font-semibold text-content">
                        {m.productId?.name || "Unknown Product"}
                      </p>
                      <p className="text-xs text-content-muted">
                        {m.productId?.sku || "—"}
                        {m.batchNo ? ` • Batch ${m.batchNo}` : ""}
                      </p>
                    </td>
                    <td>
                      <Badge tone={MOVEMENT_TONES[m.movementType] || "neutral"}>
                        {m.movementType.replaceAll("_", " ")}
                      </Badge>
                    </td>
                    <td className="text-right font-semibold tabular-nums">
                      <span
                        className={
                          m.quantityDelta >= 0 ? "text-success-700" : "text-danger-700"
                        }
                      >
                        {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </span>
                    </td>
                    <td className="text-center font-mono text-xs text-neutral-600 tabular-nums">
                      {m.previousStock} → {m.updatedStock}
                    </td>
                    <td className="text-xs text-neutral-600">
                      <p>{m.reason || "—"}</p>
                      <p className="text-content-muted">
                        {m.referenceType}
                        {m.referenceId ? ` #${m.referenceId}` : ""}
                      </p>
                    </td>
                    <td className="text-xs text-neutral-600">
                      {m.createdBy?.name || "System"}
                    </td>
                    <td className="pr-5 text-right text-xs text-content-muted">
                      {formatDate(m.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div
            className="space-y-3 lg:hidden"
            data-pagination-content="stock-movements"
          >
            {movements.map((m) => (
              <div
                key={m._id}
                className="sm-mobile-card text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-content">
                      {m.productId?.name || "Unknown Product"}
                    </p>
                    <p className="text-content-muted">{m.productId?.sku}</p>
                  </div>
                  <Badge tone={MOVEMENT_TONES[m.movementType] || "neutral"}>
                    {m.movementType.replaceAll("_", " ")}
                  </Badge>
                </div>
                <div className="mt-2.5 flex items-center justify-between rounded-control bg-surface-muted px-3 py-2">
                  <span className="font-mono text-neutral-600 tabular-nums">
                    {m.previousStock} → {m.updatedStock}
                  </span>
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      m.quantityDelta >= 0 ? "text-success-700" : "text-danger-700"
                    }`}
                  >
                    {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </span>
                </div>
                <p className="mt-2 text-neutral-600">
                  {m.reason || "—"} • {m.referenceType}
                </p>
                <p className="mt-1 text-content-muted">
                  {m.createdBy?.name || "System"} • {formatDate(m.createdAt)}
                </p>
              </div>
            ))}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            onPageChange={setPage}
            scopeId="stock-movements"
            scrollKey={JSON.stringify([debouncedSearch, movementType])}
          />
        </>
      )}
    </div>
  );
};
