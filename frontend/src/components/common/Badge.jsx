const BADGE_STYLES = {
  neutral: "bg-neutral-100 text-neutral-700 border-neutral-200",
  success: "bg-success-50 text-success-700 border-success-200",
  warning: "bg-warning-50 text-warning-700 border-warning-200",
  danger: "bg-danger-50 text-danger-700 border-danger-200",
  info: "bg-primary-50 text-primary-700 border-primary-200"
};

export const Badge = ({ children, tone = "neutral", className = "" }) => {
  return (
    <span
      className={`inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-4 tabular-nums [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0 ${BADGE_STYLES[tone] || BADGE_STYLES.neutral} ${className}`}
    >
      {children}
    </span>
  );
};
