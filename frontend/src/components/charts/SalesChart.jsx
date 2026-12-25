import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { AnimatedCard } from "../motion/AnimatedCard";
import { formatCurrency } from "../../utils/formatCurrency";

export const SalesChart = ({
  data7d = [],
  data30d = [],
  title = "Sales Overview & Trend"
}) => {
  const [range, setRange] = useState("7d");
  const chartData = range === "7d" ? data7d : data30d;

  return (
    <AnimatedCard delay={0.12} className="flex flex-col">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold tracking-[-0.015em] text-content">{title}</h2>
          <p className="mt-0.5 text-xs text-content-muted">
            Sample sales &amp; order trend (temporary mock preview)
          </p>
        </div>

        <div className="inline-flex self-start rounded-xl border border-outline bg-surface-muted p-0.5">
          {[
            { key: "7d", label: "7 Days" },
            { key: "30d", label: "30 Days" }
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setRange(item.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                range === item.key
                  ? "bg-surface text-primary-700 shadow-xs ring-1 ring-inset ring-outline/80"
                  : "text-neutral-600 hover:text-content"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="smartmartSalesFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.24} />
                <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e9eef5" vertical={false} />
            <XAxis
              dataKey="label"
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
              cursor={{ stroke: "#c7d2fe", strokeWidth: 1, strokeDasharray: "4 4" }}
              formatter={(value) => [formatCurrency(value), "Sales"]}
              contentStyle={{
                backgroundColor: "rgba(255, 255, 255, 0.98)",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                boxShadow: "0 14px 32px -8px rgb(15 23 42 / 0.14)",
                fontSize: "12px"
              }}
            />
            <Area
              type="monotone"
              dataKey="sales"
              stroke="#4f46e5"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#smartmartSalesFill)"
              activeDot={{ r: 5, fill: "#4f46e5", stroke: "#ffffff", strokeWidth: 2 }}
              animationDuration={650}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </AnimatedCard>
  );
};
