import { Filter } from "lucide-react";
import { Button } from "./Button";
import { Modal } from "./Modal";

export const MobileFiltersButton = ({
  onClick,
  activeCount,
  className = "",
}) => (
  <Button
    type="button"
    variant="outline"
    onClick={onClick}
    aria-haspopup="dialog"
    className={`w-full md:hidden ${className}`}
  >
    <Filter aria-hidden="true" />
    Filters
    {activeCount > 0 && (
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-50 px-1.5 text-[11px] font-semibold text-primary-700 ring-1 ring-primary-100">
        {activeCount}
        <span className="sr-only"> active</span>
      </span>
    )}
  </Button>
);

export const MobileFiltersModal = ({
  isOpen,
  onClose,
  onReset,
  resetLabel = "Reset filters",
  title = "Filters",
  children,
}) => (
  <div className="md:hidden">
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      centered
      maxWidth="max-w-lg"
      dialogClassName="flex min-w-0 flex-col"
    >
      <form
        className="flex min-h-0 min-w-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          onClose();
        }}
      >
        <div className="no-scrollbar min-h-0 max-h-[calc(90dvh-11rem)] min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain">
          {children}
        </div>
        <div
          className={`mt-4 grid shrink-0 gap-2.5 border-t border-outline pt-4 sm:gap-3 ${
            onReset ? "grid-cols-1 min-[360px]:grid-cols-2" : "grid-cols-1"
          }`}
        >
          {onReset && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onReset();
                onClose();
              }}
              className="min-w-0 w-full px-2"
            >
              {resetLabel}
            </Button>
          )}
          <Button type="submit" className="min-w-0 w-full px-2">
            Apply filters
          </Button>
        </div>
      </form>
    </Modal>
  </div>
);
