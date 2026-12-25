import { Inbox } from "lucide-react";

export const EmptyState = ({
  icon: Icon = Inbox,
  title = "No records found",
  description,
  action
}) => {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center justify-center rounded-card border border-dashed border-neutral-300/80 bg-surface-muted/70 px-6 py-10 text-center">
      <div aria-hidden="true" className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-primary-600 shadow-xs ring-1 ring-outline">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold tracking-tight text-neutral-800">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-content-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
