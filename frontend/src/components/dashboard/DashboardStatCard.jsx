import { motion, useReducedMotion } from "motion/react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

const ICON_ACCENTS = {
  indigo: "bg-gradient-to-br from-primary-50 to-indigo-100/80 text-primary-700 ring-1 ring-inset ring-primary-200/70",
  primary: "bg-gradient-to-br from-primary-50 to-indigo-100/80 text-primary-700 ring-1 ring-inset ring-primary-200/70",
  violet: "bg-gradient-to-br from-violet-50 to-purple-100/80 text-violet-700 ring-1 ring-inset ring-violet-200/70",
  emerald: "bg-gradient-to-br from-success-50 to-emerald-100/80 text-success-700 ring-1 ring-inset ring-success-200/70",
  success: "bg-gradient-to-br from-success-50 to-emerald-100/80 text-success-700 ring-1 ring-inset ring-success-200/70",
  amber: "bg-gradient-to-br from-warning-50 to-amber-100/80 text-warning-700 ring-1 ring-inset ring-warning-200/70",
  warning: "bg-gradient-to-br from-warning-50 to-amber-100/80 text-warning-700 ring-1 ring-inset ring-warning-200/70",
  rose: "bg-gradient-to-br from-danger-50 to-rose-100/80 text-danger-700 ring-1 ring-inset ring-danger-200/70",
  danger: "bg-gradient-to-br from-danger-50 to-rose-100/80 text-danger-700 ring-1 ring-inset ring-danger-200/70",
  neutral: "bg-gradient-to-br from-neutral-100 to-slate-100 text-neutral-700 ring-1 ring-inset ring-neutral-200/80"
};

const TOP_ACCENT_BARS = {
  indigo: "from-primary-500 to-indigo-400",
  primary: "from-primary-500 to-indigo-400",
  violet: "from-violet-500 to-purple-400",
  emerald: "from-success-600 to-emerald-400",
  success: "from-success-600 to-emerald-400",
  amber: "from-warning-700 to-amber-400",
  warning: "from-warning-700 to-amber-400",
  rose: "from-danger-600 to-rose-400",
  danger: "from-danger-600 to-rose-400",
  neutral: "from-neutral-400 to-neutral-300"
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
  delay = 0,
  featured = false
}) => {
  const isPositive = trend === "up";
  const reducedMotion = useReducedMotion();
  const resolvedTone = tone || accent || "indigo";

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reducedMotion ? 0 : 0.24,
        delay: reducedMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1]
      }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      className={`group relative flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-card border p-4 shadow-card transition-[border-color,box-shadow] duration-200 hover:shadow-[var(--shadow-card-hover)] ${
        featured
          ? "border-primary-200/90 bg-gradient-to-br from-primary-50/65 via-surface to-surface hover:border-primary-300"
          : "border-outline bg-surface hover:border-primary-200/80"
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r opacity-0 transition-opacity duration-200 group-hover:opacity-100 ${
          featured ? "opacity-100" : ""
        } ${TOP_ACCENT_BARS[resolvedTone] || TOP_ACCENT_BARS.indigo}`}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-[11px] font-semibold uppercase leading-snug tracking-[0.06em] text-content-muted">
            {title}
          </h3>
          <p className="mt-2 break-words text-xl font-bold tracking-[-0.02em] text-content tabular-nums sm:text-[1.6rem] sm:leading-tight">
            {value}
          </p>
        </div>

        {Icon && (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${
              ICON_ACCENTS[resolvedTone] || ICON_ACCENTS.indigo
            }`}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
        )}
      </div>

      {(change || subtitle) && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-neutral-100/80 pt-2.5 text-xs">
          {change && (
            <span
              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold tabular-nums ${
                isPositive
                  ? "bg-success-50 text-success-700 ring-1 ring-inset ring-success-200/70"
                  : "bg-warning-50 text-warning-700 ring-1 ring-inset ring-warning-200/70"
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
            <span className="line-clamp-1 leading-5 text-content-muted" title={subtitle}>
              {subtitle}
            </span>
          )}
        </div>
      )}
    </motion.article>
  );
};
