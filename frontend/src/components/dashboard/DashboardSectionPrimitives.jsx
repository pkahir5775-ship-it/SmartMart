import { Link } from "react-router-dom";
import { ArrowRight, CalendarClock } from "lucide-react";

export const SectionHeading = ({ id, title, description, badge }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="mt-1 h-4 w-1 shrink-0 rounded-full bg-gradient-to-b from-primary-600 to-primary-400"
      />
      <div>
        <h2 id={id} className="text-base font-bold tracking-[-0.015em] text-content">
          {title}
        </h2>
        {description && (
          <p className="mt-0.5 text-xs leading-5 text-content-muted">{description}</p>
        )}
      </div>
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
    <div className="relative flex h-full min-h-32 flex-col justify-between overflow-hidden rounded-card border border-warning-200/90 bg-gradient-to-br from-warning-50/60 via-surface to-surface p-4 shadow-card transition-[border-color,background-color,box-shadow,transform] duration-200 group-hover:-translate-y-0.5 group-hover:border-warning-700/40 group-hover:shadow-[var(--shadow-card-hover)] motion-reduce:transform-none">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-warning-700 to-amber-400"
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-content-muted">
            Near Expiry Products
          </h3>
          <p className="mt-2 text-2xl font-bold tracking-[-0.02em] text-content tabular-nums">
            {count}
          </p>
          <p className="mt-1 text-xs leading-5 text-content-muted">
            In-stock batches within the configured expiry window.
          </p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-warning-50 to-amber-100/80 text-warning-700 ring-1 ring-inset ring-warning-200/80 transition-transform duration-200 group-hover:scale-105">
          <CalendarClock className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <span className="mt-4 inline-flex min-h-9 items-center justify-between gap-2 border-t border-warning-200/70 pt-3 text-xs font-semibold text-warning-800">
        View All Near-Expiry Batches
        <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </div>
  </Link>
);
