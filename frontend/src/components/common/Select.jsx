import { useId } from "react";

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
      <select
        {...props}
        id={selectId}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={describedBy}
        className={`h-control w-full rounded-control border bg-surface px-3.5 text-sm text-content shadow-xs transition-colors duration-150 hover:border-neutral-300 focus:border-primary-600 focus:outline-none focus:ring-4 focus:ring-primary-600/10 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-500 ${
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
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
};
