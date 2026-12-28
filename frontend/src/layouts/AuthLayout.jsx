import { Outlet, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2, ShieldCheck, ShoppingBag, Store, Zap } from "lucide-react";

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

const TRUST_POINTS = ["JWT & RBAC", "GST Ready", "Live Inventory"];

export const AuthLayout = () => {
  const reducedMotion = useReducedMotion();
  const location = useLocation();
  const isSignup = location.pathname === "/signup";

  return (
    <div className="relative flex min-h-dvh overflow-x-clip bg-canvas text-content lg:h-dvh lg:overflow-y-auto no-scrollbar">
      {/* Left Brand Panel (Desktop) */}
      <aside className="relative hidden w-[42%] max-w-[560px] shrink-0 flex-col justify-between overflow-hidden bg-gradient-to-br from-primary-700 via-primary-700 to-indigo-950 p-8 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh xl:p-11">
        {/* Soft layered ambient lighting */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_92%_10%,rgba(255,255,255,0.18),transparent_46%),radial-gradient(circle_at_8%_88%,rgba(129,140,248,0.32),transparent_48%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.065]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.95) 1px, transparent 1px)",
            backgroundSize: "24px 24px"
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl"
        />

        {/* Brand mark */}
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 shadow-sm ring-1 ring-white/25 backdrop-blur-sm">
            <ShoppingBag className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <p className="text-lg font-bold leading-tight tracking-[-0.02em]">SmartMart</p>
            <p className="text-xs text-primary-100/90">Retail Billing &amp; Stock System</p>
          </div>
        </div>

        {/* Core editorial pitch */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
          className="relative my-auto space-y-5 py-6 xl:space-y-6"
        >
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold tracking-wide text-primary-50 ring-1 ring-inset ring-white/20 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
              Retail POS &amp; Inventory Platform
            </span>
            <h1 className="text-[1.75rem] font-bold leading-[1.15] tracking-[-0.025em] xl:text-[2.15rem]">
              Modern retail operations, simplified.
            </h1>
            <p className="max-w-md text-[13.5px] leading-relaxed text-primary-100/90 xl:text-sm">
              {isSignup
                ? "Request a Cashier or Store Manager account to get started once approved by your Store Admin."
                : "Sign in with your assigned store credentials to access billing, stock management, or store administration."}
            </p>
          </div>

          <div className="space-y-2.5 xl:space-y-3">
            {HIGHLIGHTS.map(({ icon: Icon, title, desc }, idx) => (
              <motion.div
                key={title}
                initial={reducedMotion ? false : { opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: reducedMotion ? 0 : 0.28,
                  delay: reducedMotion ? 0 : 0.08 + idx * 0.06,
                  ease: [0.22, 1, 0.36, 1]
                }}
                whileHover={reducedMotion ? undefined : { x: 3 }}
                className="flex items-start gap-3.5 rounded-2xl bg-white/[0.09] p-3.5 ring-1 ring-inset ring-white/15 backdrop-blur-sm transition-colors hover:bg-white/[0.13] xl:p-4"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-inset ring-white/15">
                  <Icon className="h-4 w-4 text-white" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[13.5px] font-semibold leading-snug">{title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-primary-100/85">{desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Bottom trust bar */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4 text-[11px] font-medium text-primary-100/90">
          <span>SmartMart Store Platform</span>
          <div className="flex flex-wrap items-center gap-3">
            {TRUST_POINTS.map((point) => (
              <span key={point} className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                {point}
              </span>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Auth Form Canvas */}
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-x-clip px-3 py-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-8 lg:px-8 lg:py-5 xl:px-12">
        {/* Subtle light-theme ambient accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_85%_12%,rgb(79_70_229_/_0.07),transparent_38%),radial-gradient(circle_at_25%_92%,rgb(16_185_129_/_0.05),transparent_36%)] lg:absolute"
        />

        {/* Subtle mobile brand lockup */}
        <div className="mb-5 flex items-center gap-2.5 lg:hidden">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-[0_4px_12px_-2px_rgb(79_70_229_/_0.4)] ring-1 ring-inset ring-white/20">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-lg font-bold leading-tight tracking-[-0.02em] text-content">
              SmartMart
            </p>
            <p className="text-xs text-content-muted">Retail Billing &amp; Stock</p>
          </div>
        </div>

        {/* Auth Card — width adapts cleanly to Login vs 2-column Signup */}
        <motion.div
          key={location.pathname}
          initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: reducedMotion ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
          className={`w-full rounded-[1.375rem] border border-outline/90 bg-surface/95 shadow-[0_20px_50px_-20px_rgb(15_23_42_/_0.14),0_4px_12px_-2px_rgb(15_23_42_/_0.04)] ring-1 ring-white backdrop-blur-sm transition-[max-width] duration-200 ${
            isSignup
              ? "max-w-[600px] p-4 sm:px-7 sm:py-6 xl:max-w-[640px] xl:px-8 xl:py-7"
              : "max-w-[440px] p-5 sm:p-8"
          }`}
        >
          <Outlet />
        </motion.div>

        <p className="mt-4 text-center text-[11px] font-medium text-content-muted/80 lg:mt-3">
          Protected by SmartMart role-based access control
        </p>
      </main>
    </div>
  );
};
