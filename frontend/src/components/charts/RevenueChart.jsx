import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { AnimatedCard } from "../motion/AnimatedCard";
import { formatCurrency } from "../../utils/formatCurrency";

export const RevenueChart = ({
  data = [],
  title = "Monthly Revenue vs Profit"
}) => {
  return (
    <AnimatedCard delay={0.16} className="flex flex-col">
      <div className="mb-4">
        <h2 className="text-base font-bold tracking-[-0.015em] text-content">{title}</h2>
        <p className="mt-0.5 text-xs text-content-muted">
          Sample 6-month revenue comparison (temporary mock preview)
        </p>
      </div>

      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="smartmartRevBar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4f46e5" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
              <linearGradient id="smartmartProfitBar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7c3aed" />
                <stop offset="100%" stopColor="#a78bfa" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e9eef5" vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fontSize: 12, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 12, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(val) => `₹${Math.round(val / 1000)}k`}
              width={52}
            />
            <Tooltip
              cursor={{ fill: "rgb(238 242 255 / 0.5)" }}
              formatter={(value, name) => [
                formatCurrency(value),
                name === "revenue" ? "Revenue" : "Est. Profit"
              ]}
              contentStyle={{
                backgroundColor: "rgba(255, 255, 255, 0.98)",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 14px 32px -8px rgb(15 23 42 / 0.14)",
                fontSize: "12px"
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "12px" }}
              iconType="circle"
              formatter={(val) => (val === "revenue" ? "Revenue" : "Profit")}
            />
            <Bar dataKey="revenue" fill="url(#smartmartRevBar)" radius={[6, 6, 0, 0]} maxBarSize={28} animationDuration={650} />
            <Bar dataKey="profit" fill="url(#smartmartProfitBar)" radius={[6, 6, 0, 0]} maxBarSize={28} animationDuration={750} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </AnimatedCard>
  );
};
