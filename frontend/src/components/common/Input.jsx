import { forwardRef, useId } from "react";

export const Input = forwardRef(function Input(
  {
    label,
    error,
    reserveErrorSpace = false,
    icon: Icon,
    rightElement,
    className = "",
    id,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const describedBy = [
    props["aria-describedby"],
    error ? errorId : null
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <div className="min-w-0 space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-neutral-700">
          {label}
        </label>
      )}
      <div className="group relative">
        {Icon && (
          <Icon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" aria-hidden="true" />
        )}
        <input
          {...props}
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : props["aria-invalid"]}
          aria-describedby={describedBy}
          className={`block h-control w-full rounded-control border bg-surface text-sm text-content shadow-xs placeholder:text-neutral-400 transition-colors duration-150 hover:border-neutral-300 focus:border-primary-600 focus:outline-none focus:ring-4 focus:ring-primary-600/10 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-500 ${
            Icon ? "pl-10" : "pl-3.5"
          } ${rightElement ? "pr-10" : "pr-3.5"} ${
            error ? "border-danger-600 focus:border-danger-600 focus:ring-danger-600/15" : "border-outline"
          } ${className}`}
        />
        {rightElement && (
          <div className="absolute top-1/2 right-2.5 -translate-y-1/2">
            {rightElement}
          </div>
        )}
      </div>
      {reserveErrorSpace ? (
        <div className="min-h-12">
          {error && (
            <p
              id={errorId}
              role="alert"
              className="break-words text-xs font-medium leading-4 text-danger-700"
            >
              {error}
            </p>
          )}
        </div>
      ) : (
        error && (
          <p
            id={errorId}
            role="alert"
            className="break-words text-xs font-medium text-danger-700"
          >
            {error}
          </p>
        )
      )}
    </div>
  );
});
