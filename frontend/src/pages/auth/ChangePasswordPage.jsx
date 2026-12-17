import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { changePassword } from "../../api/auth.api";
import { PageTransition } from "../../components/motion/PageTransition";
import { AnimatedCard } from "../../components/motion/AnimatedCard";
import { PageBanner } from "../../components/common/PageHeader";
import { Input } from "../../components/common/Input";
import { Button } from "../../components/common/Button";

// UI-only content and animation settings
const PASSWORD_RULES = [
  "Use at least 6 characters",
  "Choose one different from your current password",
  "Enter the same new password twice",
];

const revealMotion = (delay) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] },
});

const toggleClassName =
  "rounded-lg p-1.5 text-slate-400 transition-all duration-200 hover:bg-indigo-50 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-90";

export const ChangePasswordPage = () => {
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: "", message: "" });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
    if (status.message) setStatus({ type: "", message: "" });
  };

  const validate = () => {
    const next = {};
    if (!form.currentPassword)
      next.currentPassword = "Current password is required";
    if (!form.newPassword) {
      next.newPassword = "New password is required";
    } else if (form.newPassword.length < 6) {
      next.newPassword = "New password must be at least 6 characters";
    } else if (form.newPassword === form.currentPassword) {
      next.newPassword = "New password must be different from current password";
    }
    if (form.confirmPassword !== form.newPassword) {
      next.confirmPassword = "Passwords do not match";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setStatus({ type: "", message: "" });
    try {
      await changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setStatus({
        type: "success",
        message: "Your password has been updated.",
      });
    } catch (err) {
      setStatus({
        type: "error",
        message: err.message || "Unable to update password.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <PageBanner
          title="Change Password"
          subtitle="Update your SmartMart account password securely."
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          {/* Form */}
          <motion.div {...revealMotion(0.08)} className="min-w-0">
            <AnimatedCard className="max-w-lg lg:max-w-none">
              <AnimatePresence mode="wait">
                {status.message && (
                  <motion.div
                    key={status.type}
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.98 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className={`mb-5 flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-sm ${
                      status.type === "success"
                        ? "border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-800 shadow-emerald-500/10"
                        : "border-rose-200/80 bg-gradient-to-r from-rose-50 to-orange-50 text-rose-700 shadow-rose-500/10"
                    }`}
                    role="alert"
                  >
                    <motion.span
                      initial={{ scale: 0, rotate: -45 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 400,
                        damping: 18,
                      }}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${
                        status.type === "success"
                          ? "bg-emerald-500 shadow-emerald-500/30"
                          : "bg-rose-500 shadow-rose-500/30"
                      }`}
                    >
                      {status.type === "success" ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <AlertCircle className="h-4 w-4" />
                      )}
                    </motion.span>
                    <span className="min-w-0 break-words">
                      {status.message}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <motion.div {...revealMotion(0.14)}>
                  <Input
                    id="currentPassword"
                    type={showCurrent ? "text" : "password"}
                    label="Current Password"
                    placeholder="Enter current password"
                    icon={Lock}
                    value={form.currentPassword}
                    onChange={handleChange("currentPassword")}
                    error={errors.currentPassword}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setShowCurrent((p) => !p)}
                        className={toggleClassName}
                        aria-label="Toggle current password visibility"
                      >
                        {showCurrent ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    }
                  />
                </motion.div>

                <motion.div
                  {...revealMotion(0.2)}
                  className="border-t border-dashed border-slate-200 pt-5"
                >
                  <Input
                    id="newPassword"
                    type={showNew ? "text" : "password"}
                    label="New Password"
                    placeholder="Minimum 6 characters"
                    icon={KeyRound}
                    value={form.newPassword}
                    onChange={handleChange("newPassword")}
                    error={errors.newPassword}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setShowNew((p) => !p)}
                        className={toggleClassName}
                        aria-label="Toggle new password visibility"
                      >
                        {showNew ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    }
                  />
                </motion.div>

                <motion.div {...revealMotion(0.26)}>
                  <Input
                    id="confirmPassword"
                    type={showNew ? "text" : "password"}
                    label="Confirm New Password"
                    placeholder="Re-enter new password"
                    icon={KeyRound}
                    value={form.confirmPassword}
                    onChange={handleChange("confirmPassword")}
                    error={errors.confirmPassword}
                  />
                </motion.div>

                <motion.div
                  {...revealMotion(0.32)}
                  className="border-t border-slate-100 pt-5"
                >
                  <div className="w-full rounded-xl transition-all duration-200 has-[button:enabled]:shadow-lg has-[button:enabled]:shadow-indigo-500/20 has-[button:enabled]:hover:-translate-y-0.5 has-[button:enabled]:hover:shadow-indigo-500/35 has-[button:enabled]:active:translate-y-0 sm:inline-block sm:w-auto">
                    <Button
                      type="submit"
                      disabled={submitting}
                      className="w-full sm:w-auto"
                    >
                      {submitting && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      {submitting ? "Updating..." : "Update Password"}
                    </Button>
                  </div>
                </motion.div>
              </form>
            </AnimatedCard>
          </motion.div>

          {/* Password guidance */}
          <motion.aside
            {...revealMotion(0.18)}
            className="relative max-w-lg overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-6 text-white shadow-xl shadow-indigo-500/25 lg:max-w-none"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-white/15 blur-2xl"
            />
            <motion.div
              aria-hidden="true"
              whileHover={{ rotate: -8, scale: 1.08 }}
              className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 ring-inset"
            >
              <ShieldCheck className="h-6 w-6" />
            </motion.div>
            <h2 className="relative mt-4 text-lg font-bold tracking-tight">
              Password requirements
            </h2>
            <ul className="relative mt-4 space-y-3">
              {PASSWORD_RULES.map((rule, index) => (
                <motion.li
                  key={rule}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: 0.3 + index * 0.08 }}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-indigo-50"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-200" />
                  <span>{rule}</span>
                </motion.li>
              ))}
            </ul>
          </motion.aside>
        </div>
      </div>
    </PageTransition>
  );
};
