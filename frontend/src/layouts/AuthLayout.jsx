import { Outlet } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ShieldCheck, ShoppingBag, Store, Zap } from "lucide-react";

const HIGHLIGHTS = [
  {
    icon: Zap,
    title: "Fast Counter Operations",
    desc: "Built for high-speed barcode billing, batch control, and real-time stock accuracy."
  },
  {
    icon: ShieldCheck,
    title: "Role-Based Security",
    desc: "Strict access controls tailored for Admin, Store Manager, and Cashier workflows."
  },
  {
    icon: Store,
    title: "Multi-Device Ready",
    desc: "Clean responsive interface across counter desktops, tablets, and mobile devices."
  }
];

export const AuthLayout = () => {
  const reducedMotion = useReducedMotion();

  return (
    <div className="flex min-h-dvh overflow-x-clip bg-canvas text-content">
      {/* Left Brand Panel (Desktop) */}
      <div className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-primary-700 p-10 text-white lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.14),transparent_55%)]"
        />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-control bg-white/15 ring-1 ring-white/25">
            <ShoppingBag className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">SmartMart</p>
            <p className="text-xs text-primary-100">Retail Billing &amp; Stock System</p>
          </div>
        </div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="relative space-y-6"
        >
          <div className="space-y-2">
            <h1 className="text-3xl font-bold leading-tight tracking-tight">
              Modern retail operations, simplified.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-primary-100">
              Sign in with your assigned store credentials to access billing, stock management, or store administration.
            </p>
          </div>

          <div className="space-y-3">
            {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-start gap-3.5 rounded-card bg-white/10 p-4 ring-1 ring-white/15"
              >
                <div className="rounded-control bg-white/15 p-2">
                  <Icon className="h-4 w-4 text-white" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">{title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-primary-100">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        <p className="relative text-xs text-primary-200">
          SmartMart Store Platform · Secure JWT &amp; RBAC
        </p>
      </div>

      {/* Right Auth Form Container */}
      <div className="flex flex-1 flex-col items-center justify-center p-4 sm:p-8">
        <div className="mb-6 flex items-center gap-2.5 lg:hidden">
          <div className="flex h-10 w-10 items-center justify-center rounded-control bg-primary-600 text-white shadow-xs">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight text-content">SmartMart</p>
            <p className="text-xs text-content-muted">Retail Billing &amp; Stock</p>
          </div>
        </div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md rounded-panel border border-outline bg-surface p-6 shadow-card sm:p-8"
        >
          <Outlet />
        </motion.div>
      </div>
    </div>
  );
};
