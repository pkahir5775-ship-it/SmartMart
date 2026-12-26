import {
  cloneElement,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export const Dropdown = ({
  trigger,
  children,
  align = "right",
  widthClass = "w-64",
  panelPositionClassName = "",
  panelMaxHeightClassName = "max-h-[min(80dvh,32rem)]",
  className = ""
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerId = useId();
  const contentId = useId();
  const reducedMotion = useReducedMotion();
  const renderedTrigger = typeof trigger === "function" ? trigger(open) : trigger;

  useEffect(() => {
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutside);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
    };
  }, []);

  const toggle = () => setOpen((previous) => !previous);
  const handleTriggerClick = (event) => {
    renderedTrigger?.props?.onClick?.(event);
    if (!event.defaultPrevented) toggle();
  };
  const canCloneTrigger =
    isValidElement(renderedTrigger) && renderedTrigger.type !== Fragment;
  const triggerElement = canCloneTrigger
    ? cloneElement(renderedTrigger, {
        id: triggerId,
        "aria-expanded": open,
        "aria-haspopup": true,
        "aria-controls": contentId,
        onClick: handleTriggerClick
      })
    : (
        <button
          type="button"
          id={triggerId}
          aria-expanded={open}
          aria-haspopup="true"
          aria-controls={contentId}
          onClick={toggle}
        >
          {renderedTrigger}
        </button>
      );

  const closeMenu = () => setOpen(false);
  const handleKeyDown = (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    setOpen(false);
    document.getElementById(triggerId)?.focus();
  };

  return (
    <div
      ref={containerRef}
      className={`relative inline-block ${className}`}
      onKeyDown={handleKeyDown}
    >
      {triggerElement}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: reducedMotion ? 0 : 0.15, ease: "easeOut" }}
            id={contentId}
            aria-labelledby={triggerId}
            className={`no-scrollbar z-50 ${panelMaxHeightClassName} max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain ${widthClass} ${
              panelPositionClassName ||
              `absolute mt-2 ${align === "left" ? "left-0" : "right-0"}`
            } rounded-card border border-outline bg-surface p-1.5 shadow-overlay`}
          >
            {typeof children === "function" ? children(closeMenu) : children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
