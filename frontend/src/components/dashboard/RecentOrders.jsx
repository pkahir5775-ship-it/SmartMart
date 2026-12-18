import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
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
  const reducedMotion = useReducedMotion();

  return (
    <AnimatedCard delay={0.2} className="overflow-hidden">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-content">Recent Orders</h2>
            <Badge tone="neutral">Mock Data</Badge>
          </div>
          <p className="mt-0.5 text-xs text-content-muted">
            Preview layout until the Sales &amp; POS billing module is connected.
          </p>
        </div>

        <Link
          to="/sales"
          className="inline-flex min-h-9 items-center gap-1 rounded-control px-2.5 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-50"
        >
          View Sales
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Desktop & Tablet Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="sm-table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer</th>
              <th>Date</th>
              <th className="text-right">Amount</th>
              <th className="text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order, index) => (
              <motion.tr
                key={order.orderId}
                initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reducedMotion ? 0 : 0.16,
                  delay: reducedMotion ? 0 : 0.03 * index
                }}
              >
                <td className="font-mono text-xs font-semibold text-content">
                  {order.orderId}
                </td>
                <td className="text-neutral-700">{order.customer}</td>
                <td className="text-xs text-content-muted">{order.date}</td>
                <td className="text-right font-semibold text-content tabular-nums">
                  {formatCurrency(order.amount)}
                </td>
                <td className="text-right">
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
            className="rounded-control border border-outline bg-surface-muted/70 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-content">
                {order.orderId}
              </span>
              <Badge tone={STATUS_TONES[order.status] || "neutral"}>
                {order.status}
              </Badge>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="font-medium text-neutral-700">{order.customer}</span>
              <span className="font-semibold text-content tabular-nums">
                {formatCurrency(order.amount)}
              </span>
            </div>
            <p className="mt-1 text-xs text-content-muted">{order.date}</p>
          </div>
        ))}
      </div>
    </AnimatedCard>
  );
};
