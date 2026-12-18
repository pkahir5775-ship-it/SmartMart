import {
  CartesianGrid,
  ComposedChart,
  Line,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { AnimatedCard } from "../motion/AnimatedCard";
import { formatCurrency } from "../../utils/formatCurrency";

const formatBucket = (value, granularity) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  if (granularity === "monthly") {
    return new Intl.DateTimeFormat("en-IN", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC"
    }).format(date);
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    ...(granularity === "weekly" ? { year: "2-digit" } : {}),
    timeZone: "UTC"
  }).format(date);
};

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

export const SalesTrendChart = ({
  data = [],
  granularity = "daily",
  title = "Revenue and transactions",
  revenueLabel = "Revenue"
}) => (
  <AnimatedCard className="flex flex-col">
    <div className="mb-4">
      <h2 className="text-base font-semibold text-content">{title}</h2>
      <p className="text-xs text-content-muted">
        {revenueLabel} and completed sales for this date range.
      </p>
    </div>
    {data.length === 0 ? (
      <div className="flex h-64 items-center justify-center text-sm text-content-muted">
        No sales in this date range.
      </div>
    ) : (
      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(value) => formatBucket(value, granularity)}
              tick={{ fontSize: 11, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
              minTickGap={18}
            />
            <YAxis
              yAxisId="revenue"
              tickFormatter={formatCompactCurrency}
              tick={{ fontSize: 11, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
              width={52}
            />
            <YAxis
              yAxisId="sales"
              orientation="right"
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip
              labelFormatter={(value) => formatBucket(value, granularity)}
              formatter={(value, name) => [
                name === "revenue" ? formatCurrency(value) : value,
                name === "revenue" ? revenueLabel : "Transactions"
              ]}
              contentStyle={{
                backgroundColor: "#ffffff",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 10px 25px -5px rgb(15 23 42 / 0.1)",
                fontSize: "12px"
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "12px" }}
              formatter={(value) =>
                value === "revenue" ? revenueLabel : "Transactions"
              }
            />
            <Line
              yAxisId="revenue"
              type="monotone"
              dataKey="revenue"
              stroke="#4f46e5"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4 }}
            />
            <Line
              yAxisId="sales"
              type="monotone"
              dataKey="salesCount"
              stroke="#10b981"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    )}
  </AnimatedCard>
);
