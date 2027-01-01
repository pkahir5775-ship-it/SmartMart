import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { useDialogFocus } from "./useDialogFocus";

const DRAWER_TRANSITION = {
  duration: 0.28,
  ease: [0.22, 1, 0.36, 1],
};

const SWIPE_THRESHOLD = 80; // px

export const Drawer = ({ isOpen, onClose, title, children }) => {
  const dialogRef = useRef(null);
  const titleId = useId();
  const reducedMotion = useReducedMotion();
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  useDialogFocus(isOpen, dialogRef, onClose);

  const handleDragStart = useCallback((event) => {
    if (!dialogRef.current) return;
    const startX = event.touches?.[0]?.clientX ?? event.clientX;

    const onMove = (moveEvent) => {
      const currentX = moveEvent.touches?.[0]?.clientX ?? moveEvent.clientX;
      const delta = startX - currentX;
      // Only allow dragging right (closing direction)
      if (delta > 0) {
        setDragX(delta);
        setIsDragging(true);
      }
    };

    const onEnd = (endEvent) => {
      const currentX = endEvent.changedTouches?.[0]?.clientX ?? endEvent.clientX;
      const delta = startX - currentX;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onEnd);
      document.removeEventListener("touchmove", onMove, { passive: true });
      document.removeEventListener("touchend", onEnd);

      if (delta > SWIPE_THRESHOLD) {
        onClose();
      }
      setDragX(0);
      setIsDragging(false);
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onEnd);
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd);
  }, [onClose]);

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={reducedMotion ? { duration: 0 } : DRAWER_TRANSITION}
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
            style={{ transform: isDragging ? `translateX(${dragX}px)` : undefined }}
            onMouseDown={handleDragStart}
            onTouchStart={handleDragStart}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-outline px-4 py-3.5">
              <h2 id={titleId} className="truncate text-base font-bold tracking-tight text-content">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-505"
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
