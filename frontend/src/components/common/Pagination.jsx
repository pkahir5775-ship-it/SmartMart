import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

const paginationStateByScope = new WeakMap();

const getPageNumbers = (page, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);

  if (start > 2) pages.push("start-ellipsis");
  for (let number = start; number <= end; number += 1) {
    pages.push(number);
  }
  if (end < totalPages - 1) pages.push("end-ellipsis");
  pages.push(totalPages);
  return pages;
};

const findVisibleContent = (scope, scopeId) => {
  if (!scope) return null;
  const content = Array.from(
    scope.querySelectorAll("[data-pagination-content]"),
  ).filter((element) => !scopeId || element.dataset.paginationContent === scopeId);

  return (
    content.find((element) => element.getClientRects().length > 0) ||
    content[0] ||
    null
  );
};

const scrollToContentStart = (container, scopeId, scrollBehavior) => {
  const scope = container.closest("[data-pagination-scope]") || document;
  const content = findVisibleContent(scope, scopeId);
  if (!content) return;

  let ancestor = content;
  while (ancestor) {
    const overflowY = window.getComputedStyle(ancestor).overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
      ancestor.scrollHeight > ancestor.clientHeight
    ) {
      if (ancestor === content) {
        if (
          scrollBehavior === "smooth" &&
          typeof ancestor.scrollTo === "function"
        ) {
          ancestor.scrollTo({ top: 0, behavior: scrollBehavior });
        } else {
          ancestor.scrollTop = 0;
        }
      } else {
        const offset =
          content.getBoundingClientRect().top -
          ancestor.getBoundingClientRect().top;
        const top = ancestor.scrollTop + offset;
        if (
          scrollBehavior === "smooth" &&
          typeof ancestor.scrollTo === "function"
        ) {
          ancestor.scrollTo({ top, behavior: scrollBehavior });
        } else {
          ancestor.scrollTop = top;
        }
      }
      return;
    }

    if (ancestor === scope) break;
    ancestor = ancestor.parentElement;
  }

  const targetTop =
    content.getBoundingClientRect().top +
    (window.scrollY || document.documentElement.scrollTop || 0);
  if (scrollBehavior === "smooth") {
    window.scrollTo({ top: targetTop, behavior: scrollBehavior });
  } else {
    window.scrollTo(0, targetTop);
  }
};

export const Pagination = ({
  page,
  totalPages,
  total,
  onPageChange,
  disabled = false,
  scrollKey = "",
  scopeId = "",
  scrollBehavior = "auto",
}) => {
  const containerRef = useRef(null);
  const previousStateRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const currentState = JSON.stringify([page, scrollKey]);
    const scope = container.closest("[data-pagination-scope]") || document;

    if (scope) {
      let states = paginationStateByScope.get(scope);
      if (!states) {
        states = new Map();
        paginationStateByScope.set(scope, states);
      }

      const previousState = states.get(scopeId);
      if (previousState !== undefined && previousState !== currentState) {
        scrollToContentStart(container, scopeId, scrollBehavior);
      }
      states.set(scopeId, currentState);
      return;
    }

    if (
      previousStateRef.current !== null &&
      previousStateRef.current !== currentState
    ) {
      scrollToContentStart(container, scopeId, scrollBehavior);
    }
    previousStateRef.current = currentState;
  }, [page, scopeId, scrollBehavior, scrollKey]);

  if (!totalPages || totalPages <= 1) {
    return (
      <div ref={containerRef} className="w-full">
        {total > 0 ? (
          <p className="mt-4 text-xs text-content-muted" aria-live="polite">
            Showing {total} {total === 1 ? "item" : "items"}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full">
      <nav
        aria-label="Pagination"
        className="mt-3 flex w-full min-w-0 flex-col items-center justify-between gap-2 border-t border-neutral-100 pt-3 sm:mt-4 sm:flex-row sm:gap-3 sm:pt-4"
      >
        <p className="text-[11px] text-content-muted tabular-nums sm:text-xs" aria-live="polite">
          Page <span className="font-semibold text-neutral-700">{page}</span> of{" "}
          <span className="font-semibold text-neutral-700">{totalPages}</span> (
          {total} total)
        </p>

        <div className="flex max-w-full flex-nowrap items-center justify-center gap-1 overflow-x-auto no-scrollbar sm:gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-8 min-w-8 shrink-0 px-1.5 text-[11px] sm:h-9 sm:min-w-9 sm:px-3 sm:text-xs [&>svg]:h-3.5 [&>svg]:w-3.5 sm:[&>svg]:h-4 sm:[&>svg]:w-4"
            disabled={disabled || page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Previous</span>
          </Button>

          {getPageNumbers(page, totalPages).map((number, index) =>
            typeof number === "number" ? (
              <Button
                key={number}
                variant={page === number ? "primary" : "outline"}
                size="sm"
                className="h-8 min-w-7 shrink-0 px-1.5 text-[11px] tabular-nums sm:h-9 sm:min-w-9 sm:px-2 sm:text-xs"
                disabled={disabled || page === number}
                aria-label={`Go to page ${number}`}
                aria-current={page === number ? "page" : undefined}
                onClick={() => onPageChange(number)}
              >
                {number}
              </Button>
            ) : (
              <span
                key={`${number}-${index}`}
                aria-hidden="true"
                className="shrink-0 px-0.5 text-xs text-content-muted sm:px-1 sm:text-sm"
              >
                …
              </span>
            ),
          )}

          <Button
            variant="outline"
            size="sm"
            className="h-8 min-w-8 shrink-0 px-1.5 text-[11px] sm:h-9 sm:min-w-9 sm:px-3 sm:text-xs [&>svg]:h-3.5 [&>svg]:w-3.5 sm:[&>svg]:h-4 sm:[&>svg]:w-4"
            disabled={disabled || page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </nav>
    </div>
  );
};
