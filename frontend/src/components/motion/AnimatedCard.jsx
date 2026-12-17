import { motion, useReducedMotion } from "motion/react";

export const AnimatedCard = ({ children, className = "", delay = 0 }) => {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reducedMotion ? 0 : 0.22,
        delay: reducedMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1]
      }}
      className={`rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5 ${className}`}
    >
      {children}
    </motion.div>
  );
};
