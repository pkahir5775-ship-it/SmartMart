import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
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

export const CategorySalesChart = ({ data = [] }) => (
  <AnimatedCard className="flex flex-col">
    <div className="mb-4">
      <h2 className="text-base font-semibold text-content">Category revenue</h2>
      <p className="text-xs text-content-muted">
        Sales are grouped using each product&apos;s current category.
      </p>
    </div>
    {data.length === 0 ? (
      <div className="flex h-64 items-center justify-center text-sm text-content-muted">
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
            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" horizontal={false} />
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
              width={130}
              tick={{ fontSize: 11, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => [formatCurrency(value), "Revenue"]}
              contentStyle={{
                backgroundColor: "#ffffff",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 10px 25px -5px rgb(15 23 42 / 0.1)",
                fontSize: "12px"
              }}
            />
            <Bar dataKey="revenue" fill="#6366f1" radius={[0, 6, 6, 0]} maxBarSize={24} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    )}
  </AnimatedCard>
);
