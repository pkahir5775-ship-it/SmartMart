import { useEffect, useRef } from "react";

const dialogStack = [];
let bodyOverflowBeforeDialog = "";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const getFocusableElements = (dialog) =>
  Array.from(dialog.querySelectorAll(FOCUSABLE_SELECTOR)).filter((element) => {
    const style = window.getComputedStyle(element);
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      element.getAttribute("aria-hidden") !== "true"
    );
  });

export const useDialogFocus = (isOpen, dialogRef, onClose) => {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = isOpen ? dialogRef.current : null;
    if (!dialog) return undefined;

    const previouslyFocused = document.activeElement;
    dialogStack.push(dialog);
    if (dialogStack.length === 1) {
      bodyOverflowBeforeDialog = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }

    const focusableElements = getFocusableElements(dialog);
    (focusableElements[0] || dialog).focus();

    const handleKeyDown = (event) => {
      if (dialogStack[dialogStack.length - 1] !== dialog) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") return;

      const currentFocusableElements = getFocusableElements(dialog);
      if (currentFocusableElements.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = currentFocusableElements[0];
      const last = currentFocusableElements[currentFocusableElements.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first || !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const stackIndex = dialogStack.lastIndexOf(dialog);
      if (stackIndex !== -1) dialogStack.splice(stackIndex, 1);

      if (dialogStack.length === 0) {
        document.body.style.overflow = bodyOverflowBeforeDialog;
      }

      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [isOpen, dialogRef]);
};
