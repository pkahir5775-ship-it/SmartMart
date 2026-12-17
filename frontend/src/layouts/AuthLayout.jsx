import { Outlet } from "react-router-dom";
import { motion } from "motion/react";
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
  return (
    <div className="flex min-h-dvh overflow-x-clip bg-gradient-to-br from-slate-50 via-white to-indigo-50/40 text-slate-900">
      {/* Left Brand Panel (Desktop) */}
      <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-linear-to-br from-indigo-600 via-indigo-700 to-violet-700 p-10 text-white lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-violet-400/20 blur-3xl"
        />
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs">
            <ShoppingBag className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">SmartMart</p>
            <p className="text-xs text-indigo-100">Retail Billing &amp; Stock System</p>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="space-y-6"
        >
          <div className="space-y-2">
            <h1 className="text-3xl font-bold leading-tight tracking-tight">
              Modern retail operations, simplified.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-indigo-100">
              Sign in with your assigned store credentials to access billing, stock management, or store administration.
            </p>
          </div>

          <div className="space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-start gap-3.5 rounded-xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-xs"
              >
                <div className="rounded-lg bg-white/15 p-2">
                  <Icon className="h-4 w-4 text-white" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">{title}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-indigo-100">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        <p className="text-xs text-indigo-200">
          SmartMart Store Platform • Secure JWT &amp; RBAC
        </p>
      </div>

      {/* Right Auth Form Container */}
      <div className="flex flex-1 flex-col items-center justify-center p-4 sm:p-8">
        <div className="mb-6 flex items-center gap-2.5 lg:hidden">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight text-slate-900">SmartMart</p>
            <p className="text-xs text-slate-500">Retail Billing &amp; Stock</p>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-6 shadow-xl shadow-slate-900/[0.04] backdrop-blur-sm sm:p-8"
        >
          <Outlet />
        </motion.div>
      </div>
    </div>
  );
};
