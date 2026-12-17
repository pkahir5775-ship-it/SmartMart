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
      <div ref={containerRef}>
        {total > 0 ? (
          <p className="mt-4 text-xs text-content-muted" aria-live="polite">
            Showing {total} {total === 1 ? "item" : "items"}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={containerRef}>
      <nav
        aria-label="Pagination"
        className="mt-4 flex min-w-0 flex-col items-center justify-between gap-3 border-t border-neutral-100 pt-4 sm:flex-row"
      >
        <p className="text-xs text-content-muted tabular-nums" aria-live="polite">
          Page <span className="font-semibold text-neutral-700">{page}</span> of{" "}
          <span className="font-semibold text-neutral-700">{totalPages}</span> (
          {total} total)
        </p>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={disabled || page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>

          {getPageNumbers(page, totalPages).map((number, index) =>
            typeof number === "number" ? (
              <Button
                key={number}
                variant={page === number ? "primary" : "outline"}
                size="sm"
                className="min-w-9 px-2"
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
                className="px-1 text-sm text-content-muted"
              >
                …
              </span>
            ),
          )}

          <Button
            variant="outline"
            size="sm"
            disabled={disabled || page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </nav>
    </div>
  );
};
