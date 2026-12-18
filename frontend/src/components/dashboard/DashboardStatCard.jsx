import { motion, useReducedMotion } from "motion/react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

const ICON_ACCENTS = {
  indigo: "bg-primary-50 text-primary-700 ring-1 ring-primary-100",
  primary: "bg-primary-50 text-primary-700 ring-1 ring-primary-100",
  violet: "bg-violet-50 text-violet-700 ring-1 ring-violet-100",
  emerald: "bg-success-50 text-success-700 ring-1 ring-success-200/70",
  success: "bg-success-50 text-success-700 ring-1 ring-success-200/70",
  amber: "bg-warning-50 text-warning-700 ring-1 ring-warning-200/70",
  warning: "bg-warning-50 text-warning-700 ring-1 ring-warning-200/70",
  rose: "bg-danger-50 text-danger-700 ring-1 ring-danger-200/70",
  danger: "bg-danger-50 text-danger-700 ring-1 ring-danger-200/70",
  neutral: "bg-neutral-100 text-neutral-700 ring-1 ring-neutral-200/70"
};

export const DashboardStatCard = ({
  title,
  value,
  change,
  trend = "up",
  subtitle,
  icon: Icon,
  accent,
  tone,
  delay = 0
}) => {
  const isPositive = trend === "up";
  const reducedMotion = useReducedMotion();
  const resolvedTone = tone || accent || "indigo";

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reducedMotion ? 0 : 0.2,
        delay: reducedMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1]
      }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      className="flex h-full min-w-0 flex-col justify-between rounded-card border border-outline bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-primary-200 hover:shadow-[var(--shadow-card-hover)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[11px] font-semibold uppercase tracking-wider text-content-muted">
            {title}
          </h3>
          <p className="mt-2 break-words text-xl font-semibold tracking-tight text-content tabular-nums sm:text-2xl">
            {value}
          </p>
        </div>

        {Icon && (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control ${
              ICON_ACCENTS[resolvedTone] || ICON_ACCENTS.indigo
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>

      {(change || subtitle) && (
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          {change && (
            <span
              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold tabular-nums ${
                isPositive
                  ? "bg-success-50 text-success-700"
                  : "bg-warning-50 text-warning-700"
              }`}
            >
              {isPositive ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {change}
            </span>
          )}
          {subtitle && (
            <span className="leading-5 text-content-muted">{subtitle}</span>
          )}
        </div>
      )}
    </motion.article>
  );
};
