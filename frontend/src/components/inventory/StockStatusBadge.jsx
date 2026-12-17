import { Badge } from "../common/Badge";

const STATUS_META = {
  in_stock: { label: "In Stock", tone: "success" },
  low_stock: { label: "Low Stock", tone: "warning" },
  out_of_stock: { label: "Out of Stock", tone: "danger" }
};

export const StockStatusBadge = ({ status }) => {
  const meta = STATUS_META[status] || STATUS_META.in_stock;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
};
