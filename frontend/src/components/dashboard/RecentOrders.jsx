import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { AnimatedCard } from "../motion/AnimatedCard";
import { Badge } from "../common/Badge";
import { formatCurrency } from "../../utils/formatCurrency";

const STATUS_TONES = {
  Completed: "success",
  "Split Paid": "info",
  Returned: "warning"
};

export const RecentOrders = ({ orders = [] }) => {
  return (
    <AnimatedCard delay={0.2} className="overflow-hidden">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">Recent Orders</h2>
            <Badge tone="neutral">Mock Data</Badge>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Preview layout until the Sales &amp; POS billing module is connected.
          </p>
        </div>

        <Link
          to="/sales"
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
        >
          View Sales
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Desktop & Tablet Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="py-3 pr-4">Order ID</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="py-3 pl-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((order, index) => (
              <motion.tr
                key={order.orderId}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: 0.04 * index }}
                className="transition-colors hover:bg-slate-50"
              >
                <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-800">
                  {order.orderId}
                </td>
                <td className="px-4 py-3 text-slate-700">{order.customer}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{order.date}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">
                  {formatCurrency(order.amount)}
                </td>
                <td className="py-3 pl-4 text-right">
                  <Badge tone={STATUS_TONES[order.status] || "neutral"}>
                    {order.status}
                  </Badge>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="space-y-3 md:hidden">
        {orders.map((order) => (
          <div
            key={order.orderId}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-slate-800">
                {order.orderId}
              </span>
              <Badge tone={STATUS_TONES[order.status] || "neutral"}>
                {order.status}
              </Badge>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">{order.customer}</span>
              <span className="font-bold text-slate-900">
                {formatCurrency(order.amount)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">{order.date}</p>
          </div>
        ))}
      </div>
    </AnimatedCard>
  );
};
