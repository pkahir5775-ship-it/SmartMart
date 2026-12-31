import { memo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { TrendingUp } from "lucide-react";
import { AnimatedCard } from "../motion/AnimatedCard";
import { ErrorState } from "../common/ErrorState";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatSalesTrendBucket } from "../../utils/salesTrend";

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

export const SalesTrendChart = memo(({
  data = [],
  granularity = "daily",
  title = "Revenue and transactions",
  revenueLabel = "Revenue",
  loading = false,
  error = "",
  onRetry
}) => (
  <AnimatedCard className="flex h-full flex-col">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-base font-bold tracking-[-0.015em] text-content">{title}</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          {revenueLabel} and completed sales for this date range.
        </p>
      </div>
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200/70">
        <TrendingUp className="h-4 w-4" aria-hidden="true" />
      </span>
    </div>
    {error ? (
      <div className="flex h-64 items-center justify-center sm:h-72">
        <ErrorState message={error} onRetry={onRetry} />
      </div>
    ) : loading ? (
      <div
        className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-outline bg-surface-muted/60 text-sm text-content-muted sm:h-72"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div className="sm-shimmer h-28 w-4/5 rounded-xl" />
        <span className="text-xs font-medium">Updating trend data...</span>
      </div>
    ) : data.length === 0 ? (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-outline bg-surface-muted/50 text-sm text-content-muted sm:h-72">
        No sales in this date range.
      </div>
    ) : (
      <div className="h-64 w-full min-w-0 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 6, left: -4, bottom: 0 }}>
            <defs>
              <linearGradient id="smartmartTrendRevenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-primary-600)" stopOpacity={0.22} />
                <stop offset="55%" stopColor="var(--color-primary-500)" stopOpacity={0.07} />
                <stop offset="100%" stopColor="var(--color-primary-500)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-outline)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(value) =>
                formatSalesTrendBucket(value, granularity)
              }
              tick={{ fontSize: 11, fill: "var(--color-content-muted)" }}
              axisLine={false}
              tickLine={false}
              minTickGap={18}
            />
            <YAxis
              yAxisId="revenue"
              tickFormatter={formatCompactCurrency}
              tick={{ fontSize: 11, fill: "var(--color-content-muted)" }}
              axisLine={false}
              tickLine={false}
              width={54}
            />
            <YAxis
              yAxisId="sales"
              orientation="right"
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "var(--color-content-muted)" }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip
              labelFormatter={(value) =>
                formatSalesTrendBucket(value, granularity)
              }
              formatter={(value, name) => [
                name === "revenue" ? formatCurrency(value) : value,
                name === "revenue" ? revenueLabel : "Transactions"
              ]}
              cursor={{ stroke: "var(--color-primary-500)", strokeWidth: 1, strokeDasharray: "4 4" }}
              contentStyle={{
                backgroundColor: "rgba(255, 255, 255, 0.98)",
                borderRadius: "var(--radius-card)",
                border: "1px solid var(--color-outline)",
                boxShadow: "0 14px 32px -8px rgb(15 23 42 / 0.14)",
                fontSize: "12px",
                padding: "10px 12px"
              }}
              labelStyle={{
                fontWeight: 700,
                color: "var(--color-content)",
                marginBottom: "4px"
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
              layout="vertical"
              align="right"
              verticalAlign="top"
              iconType="circle"
              formatter={(value) =>
                value === "revenue" ? revenueLabel : "Transactions"
              }
            />
            <Area
              yAxisId="revenue"
              type="monotone"
              dataKey="revenue"
              stroke="var(--color-primary-600)"
              strokeWidth={2.5}
              fill="url(#smartmartTrendRevenueFill)"
              fillOpacity={1}
              activeDot={{ r: 5, fill: "var(--color-primary-600)", stroke: "#ffffff", strokeWidth: 2 }}
              animationDuration={650}
            />
            <Line
              yAxisId="sales"
              type="monotone"
              dataKey="salesCount"
              stroke="var(--color-success-600)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: "var(--color-success-600)", stroke: "#ffffff", strokeWidth: 2 }}
              animationDuration={750}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    )}
  </AnimatedCard>
));