import { motion, useReducedMotion } from "motion/react";

const VARIANTS = {
  primary:
    "bg-gradient-to-b from-primary-600 to-primary-700 text-white shadow-[0_1px_2px_rgb(67_56_202_/_0.3),0_4px_12px_-4px_rgb(79_70_229_/_0.45)] ring-1 ring-inset ring-white/15 hover:from-primary-500 hover:to-primary-700 hover:shadow-[0_2px_4px_rgb(67_56_202_/_0.3),0_8px_18px_-4px_rgb(79_70_229_/_0.45)] focus-visible:ring-primary-500",
  secondary:
    "bg-secondary-100 text-secondary-700 ring-1 ring-inset ring-secondary-200/70 hover:bg-secondary-200/80 focus-visible:ring-secondary-600",
  outline:
    "border border-outline bg-surface text-neutral-700 shadow-xs hover:border-primary-200 hover:bg-primary-50/35 hover:text-primary-800 focus-visible:ring-primary-500",
  ghost:
    "text-neutral-600 hover:bg-neutral-100/90 hover:text-neutral-900 focus-visible:ring-primary-500",
  danger:
    "bg-gradient-to-b from-danger-600 to-danger-700 text-white shadow-[0_1px_2px_rgb(190_18_60_/_0.3),0_4px_12px_-4px_rgb(225_29_72_/_0.4)] ring-1 ring-inset ring-white/15 hover:from-danger-600 hover:to-danger-800 focus-visible:ring-danger-600"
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
