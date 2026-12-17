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
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">
          Sample 6-month revenue comparison (temporary mock preview)
        </p>
      </div>

      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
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
              formatter={(value, name) => [
                formatCurrency(value),
                name === "revenue" ? "Revenue" : "Est. Profit"
              ]}
              contentStyle={{
                borderRadius: "10px",
                borderColor: "#e2e8f0",
                fontSize: "12px"
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "12px" }}
              formatter={(val) => (val === "revenue" ? "Revenue" : "Profit")}
            />
            <Bar dataKey="revenue" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar dataKey="profit" fill="#8b5cf6" radius={[6, 6, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </AnimatedCard>
  );
};
