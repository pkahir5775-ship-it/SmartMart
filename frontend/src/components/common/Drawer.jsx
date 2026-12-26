import { useId, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { useDialogFocus } from "./useDialogFocus";

const BACKDROP_TRANSITION = { duration: 0.12, ease: "easeOut" };
const DRAWER_TRANSITION = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1],
};

export const Drawer = ({ isOpen, onClose, title, children }) => {
  const dialogRef = useRef(null);
  const titleId = useId();
  const reducedMotion = useReducedMotion();
  useDialogFocus(isOpen, dialogRef, onClose);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={reducedMotion ? { duration: 0 } : BACKDROP_TRANSITION}
            onClick={onClose}
            className="fixed inset-0 bg-neutral-900/45"
            aria-hidden="true"
          />
          <motion.aside
            ref={dialogRef}
            initial={reducedMotion ? false : { x: "-100%" }}
            animate={{ x: 0 }}
            exit={reducedMotion ? undefined : { x: "-100%" }}
            transition={reducedMotion ? { duration: 0 } : DRAWER_TRANSITION}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col rounded-r-panel border-r border-outline bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] shadow-overlay"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-outline px-4 py-3.5">
              <h2 id={titleId} className="truncate text-base font-bold tracking-tight text-content">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                aria-label="Close drawer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
