import { Badge } from "../common/Badge";

const STATUS_META = {
  draft: { label: "Draft", tone: "neutral" },
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "info" },
  partially_received: { label: "Partially Received", tone: "warning" },
  received: { label: "Received", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" }
};

export const PoStatusBadge = ({ status }) => {
  const meta = STATUS_META[status] || STATUS_META.draft;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
};
