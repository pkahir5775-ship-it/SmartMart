import { motion, useReducedMotion } from "motion/react";

const VARIANTS = {
  primary:
    "bg-primary-600 text-white shadow-xs hover:bg-primary-700 focus-visible:ring-primary-500",
  secondary:
    "bg-secondary-100 text-secondary-700 hover:bg-secondary-200 focus-visible:ring-secondary-600",
  outline:
    "border border-outline bg-surface text-neutral-700 shadow-xs hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-900 focus-visible:ring-primary-500",
  ghost:
    "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-primary-500",
  danger:
    "bg-danger-600 text-white shadow-xs hover:bg-danger-700 focus-visible:ring-danger-600"
};

const SIZES = {
  sm: "h-9 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-sm sm:text-base"
};

export const Button = ({
  children,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  disabled = false,
  ...props
}) => {
  const reducedMotion = useReducedMotion();

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileHover={disabled || reducedMotion ? undefined : { y: -0.5 }}
      whileTap={disabled || reducedMotion ? undefined : { scale: 0.98 }}
      transition={{ duration: reducedMotion ? 0 : 0.14, ease: "easeOut" }}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
};
