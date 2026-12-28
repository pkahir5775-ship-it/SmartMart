import { useId } from "react";
import { ChevronDown } from "lucide-react";

export const Select = ({
  label,
  error,
  options = [],
  placeholder,
  className = "",
  id,
  ...props
}) => {
  const generatedId = useId();
  const selectId = id || generatedId;
  const errorId = `${selectId}-error`;
  const describedBy = [
    props["aria-describedby"],
    error ? errorId : null
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <div className="min-w-0 space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-neutral-700">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          {...props}
          id={selectId}
          aria-invalid={error ? true : props["aria-invalid"]}
          aria-describedby={describedBy}
          className={`block h-control w-full appearance-none rounded-control border bg-surface py-0 pl-3.5 pr-9 text-sm leading-normal text-content shadow-xs transition-colors duration-150 hover:border-neutral-300 focus:border-primary-600 focus:outline-none focus:ring-4 focus:ring-primary-600/10 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-500 ${
            error ? "border-danger-600 focus:border-danger-600 focus:ring-danger-600/15" : "border-outline"
          } ${className}`}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-neutral-400"
        />
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
};
