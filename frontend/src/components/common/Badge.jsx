const BADGE_STYLES = {
  neutral: "bg-neutral-100/90 text-neutral-700 border-neutral-200/90",
  success: "bg-success-50 text-success-800 border-success-200/90",
  warning: "bg-warning-50 text-warning-800 border-warning-200/90",
  danger: "bg-danger-50 text-danger-800 border-danger-200/90",
  info: "bg-primary-50 text-primary-700 border-primary-200/90"
};

const DOT_STYLES = {
  neutral: "bg-neutral-500",
  success: "bg-success-600",
  warning: "bg-warning-700",
  danger: "bg-danger-600",
  info: "bg-primary-600"
};

export const Badge = ({ children, tone = "neutral", dot = false, className = "" }) => {
  return (
    <span
      className={`inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-4 tracking-[0.01em] tabular-nums [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0 ${BADGE_STYLES[tone] || BADGE_STYLES.neutral} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_STYLES[tone] || DOT_STYLES.neutral}`}
        />
      )}
      {children}
    </span>
  );
};
