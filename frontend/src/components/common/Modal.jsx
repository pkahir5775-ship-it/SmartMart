import { useId, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { useDialogFocus } from "./useDialogFocus";

export const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
  centered = false,
  scrollable = false,
  overlayClassName = "",
  dialogClassName = "",
  fullScreenMobile = false,
}) => {
  const dialogRef = useRef(null);
  const titleId = useId();
  const reducedMotion = useReducedMotion();
  useDialogFocus(isOpen, dialogRef, onClose);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className={`fixed inset-0 z-50 flex justify-center ${
            centered
              ? "items-center p-3 sm:p-4"
              : fullScreenMobile
              ? "items-center p-0"
              : "items-end p-0 sm:items-center sm:p-4"
          } ${overlayClassName}`}
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-neutral-900/45 backdrop-blur-[3px]"
            aria-hidden="true"
          />
          <motion.div
            ref={dialogRef}
            initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: centered ? 8 : fullScreenMobile ? 0 : 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, scale: 0.97, y: centered ? 6 : fullScreenMobile ? 0 : 16 }}
            transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={`relative z-10 max-h-[90dvh] w-full min-w-0 overscroll-contain ${maxWidth} border border-outline bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-overlay sm:p-6 ${
              scrollable
                ? "flex flex-col overflow-hidden rounded-t-2xl sm:rounded-panel"
                : centered
                ? "overflow-hidden rounded-2xl sm:rounded-panel"
                : fullScreenMobile
                ? "min-h-[85dvh] rounded-none sm:rounded-panel sm:max-h-[90dvh]"
                : "no-scrollbar overflow-y-auto rounded-t-2xl sm:rounded-panel"
            } ${dialogClassName}`}
          >
            <div className="mb-4 flex shrink-0 items-start justify-between gap-3 border-b border-neutral-100 pb-3.5">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="min-w-0 break-words text-base font-semibold tracking-tight text-content sm:text-lg"
                >
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 break-words text-xs leading-relaxed text-content-muted sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                aria-label="Close modal"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
