import { Link } from "react-router-dom";
import { ArrowRight, CalendarClock } from "lucide-react";

export const SectionHeading = ({ id, title, description, badge }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h2 id={id} className="text-base font-semibold tracking-tight text-content">
        {title}
      </h2>
      {description && (
        <p className="mt-0.5 text-xs leading-5 text-content-muted">{description}</p>
      )}
    </div>
    {badge}
  </div>
);

export const NearExpiryCard = ({ count }) => (
  <Link
    to="/inventory?filter=near-expiry"
    aria-label="View all near-expiry batches"
    className="group block min-w-0 rounded-card focus:outline-none focus-visible:ring-2 focus-visible:ring-warning-700 focus-visible:ring-offset-2"
  >
    <div className="flex h-full min-h-32 flex-col justify-between rounded-card border border-warning-200 bg-surface p-4 shadow-card transition-[border-color,background-color,box-shadow,transform] duration-150 group-hover:-translate-y-0.5 group-hover:border-warning-700/40 group-hover:bg-warning-50/40 group-hover:shadow-[var(--shadow-card-hover)] motion-reduce:transform-none">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
            Near Expiry Products
          </h3>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-content tabular-nums">
            {count}
          </p>
          <p className="mt-1 text-xs leading-5 text-content-muted">
            In-stock batches within the configured expiry window.
          </p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-warning-50 text-warning-700 ring-1 ring-warning-200/70">
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <span className="mt-4 inline-flex min-h-9 items-center justify-between gap-2 border-t border-warning-200/80 pt-3 text-sm font-semibold text-warning-800">
        View All
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </div>
  </Link>
);
