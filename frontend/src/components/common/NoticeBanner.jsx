import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

const TONE_STYLES = {
  success: {
    wrapper: "border-success-200 bg-success-50 text-success-800",
    iconWrap: "bg-success-600 text-white",
    dismiss: "text-success-800 hover:bg-success-100/80 focus-visible:ring-success-600",
    Icon: CheckCircle2
  },
  error: {
    wrapper: "border-danger-200 bg-danger-50 text-danger-800",
    iconWrap: "bg-danger-600 text-white",
    dismiss: "text-danger-800 hover:bg-danger-100/80 focus-visible:ring-danger-600",
    Icon: AlertCircle
  },
  warning: {
    wrapper: "border-warning-200 bg-warning-50 text-warning-800",
    iconWrap: "bg-warning-700 text-white",
    dismiss: "text-warning-800 hover:bg-warning-100/80 focus-visible:ring-warning-700",
    Icon: AlertCircle
  },
  info: {
    wrapper: "border-primary-200 bg-primary-50 text-primary-800",
    iconWrap: "bg-primary-600 text-white",
    dismiss: "text-primary-800 hover:bg-primary-100/80 focus-visible:ring-primary-600",
    Icon: Info
  }
};

export const NoticeBanner = ({
  message,
  tone = "success",
  onDismiss,
  className = ""
}) => {
  const reducedMotion = useReducedMotion();
  const style = TONE_STYLES[tone] || TONE_STYLES.info;
  const Icon = style.Icon;

  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div
          key={`${tone}-${message}`}
          initial={reducedMotion ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
          role={tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-card border px-3.5 py-2.5 text-sm shadow-xs ${style.wrapper} ${className}`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-control ${style.iconWrap}`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 font-medium break-words">{message}</span>
          </div>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control transition-colors focus:outline-none focus-visible:ring-2 ${style.dismiss}`}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
