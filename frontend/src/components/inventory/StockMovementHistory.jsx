import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import { getStockMovements } from "../../api/inventory.api";
import { useDebounce } from "../../hooks/useDebounce";
import { formatDate } from "../../utils/formatDate";
import { Badge } from "../common/Badge";
import { Select } from "../common/Select";
import { LoadingState } from "../common/LoadingState";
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
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by product, SKU, reason, or batch..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
        <LoadingState label="Loading movement history..." />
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
            className="hidden overflow-x-auto lg:block"
            data-pagination-content="stock-movements"
          >
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 pr-4">Product</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-center">Prev → New</th>
                  <th className="px-3 py-3">Reason / Ref</th>
                  <th className="px-3 py-3">User</th>
                  <th className="py-3 pl-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m, idx) => (
                  <motion.tr
                    key={m._id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, delay: 0.02 * idx }}
                    className="hover:bg-slate-50"
                  >
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">
                        {m.productId?.name || "Unknown Product"}
                      </p>
                      <p className="text-xs text-slate-400">
                        {m.productId?.sku || "—"}
                        {m.batchNo ? ` • Batch ${m.batchNo}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={MOVEMENT_TONES[m.movementType] || "neutral"}>
                        {m.movementType.replaceAll("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-right font-bold">
                      <span
                        className={
                          m.quantityDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                        }
                      >
                        {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs text-slate-600">
                      {m.previousStock} → {m.updatedStock}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      <p>{m.reason || "—"}</p>
                      <p className="text-slate-400">
                        {m.referenceType}
                        {m.referenceId ? ` #${m.referenceId}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      {m.createdBy?.name || "System"}
                    </td>
                    <td className="py-3 pl-3 text-right text-xs text-slate-500">
                      {formatDate(m.createdAt)}
                    </td>
                  </motion.tr>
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
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {m.productId?.name || "Unknown Product"}
                    </p>
                    <p className="text-slate-500">{m.productId?.sku}</p>
                  </div>
                  <Badge tone={MOVEMENT_TONES[m.movementType] || "neutral"}>
                    {m.movementType.replaceAll("_", " ")}
                  </Badge>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <span className="font-mono text-slate-600">
                    {m.previousStock} → {m.updatedStock}
                  </span>
                  <span
                    className={`text-sm font-bold ${
                      m.quantityDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </span>
                </div>
                <p className="mt-1.5 text-slate-600">
                  {m.reason || "—"} • {m.referenceType}
                </p>
                <p className="mt-1 text-slate-400">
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
