import { memo, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { BarChart3 } from "lucide-react";
import { AnimatedCard } from "../motion/AnimatedCard";
import { formatCurrency } from "../../utils/formatCurrency";

const formatCompactCurrency = (value) => {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 1_000_000) {
    return `₹${(amount / 1_000_000).toFixed(1)}m`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `₹${(amount / 1_000).toFixed(1)}k`;
  }
  return `₹${Math.round(amount)}`;
};

const useCompactChart = () => {
  const [compact, setCompact] = useState(
    () => typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 479.98px)").matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const media = window.matchMedia("(max-width: 479.98px)");
    const onChange = (event) => setCompact(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return compact;
};

export const CategorySalesChart = memo(({ data = [] }) => {
  const isCompact = useCompactChart();
  return (
  <AnimatedCard className="flex h-full flex-col">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-[-0.015em] text-content">Category revenue</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Sales are grouped using each product&apos;s current category.
        </p>
      </div>
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200/70">
        <BarChart3 className="h-4 w-4" aria-hidden="true" />
      </span>
    </div>
    {data.length === 0 ? (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-outline bg-surface-muted/50 text-sm text-content-muted sm:h-72">
        No category sales in this date range.
      </div>
    ) : (
      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data.slice(0, 10)}
            layout="vertical"
            margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
          >
            <defs>
              <linearGradient id="smartmartCategoryBarFill" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#4f46e5" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e9eef5" horizontal={false} />
            <XAxis
              type="number"
              tickFormatter={formatCompactCurrency}
              tick={{ fontSize: 11, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="categoryName"
              width={isCompact ? 82 : 124}
              tickFormatter={(value) => {
                const label = String(value || "");
                const limit = isCompact ? 11 : 18;
                return label.length > limit ? `${label.slice(0, limit - 1)}…` : label;
              }}
              tick={{ fontSize: isCompact ? 10 : 11, fill: "#475569", fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgb(238 242 255 / 0.5)" }}
              formatter={(value) => [formatCurrency(value), "Revenue"]}
              contentStyle={{
                backgroundColor: "rgba(255, 255, 255, 0.98)",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 14px 32px -8px rgb(15 23 42 / 0.14)",
                fontSize: "12px",
                padding: "10px 12px"
              }}
              labelStyle={{
                fontWeight: 700,
                color: "#0f172a",
                marginBottom: "4px"
              }}
            />
            <Bar
              dataKey="revenue"
              fill="url(#smartmartCategoryBarFill)"
              radius={[0, 8, 8, 0]}
              maxBarSize={24}
              animationDuration={650}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    )}
  </AnimatedCard>
  );
});
