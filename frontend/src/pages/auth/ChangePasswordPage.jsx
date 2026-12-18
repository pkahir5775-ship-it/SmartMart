import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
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
import { NoticeBanner } from "../../components/common/NoticeBanner";

// UI-only content and animation settings
const PASSWORD_RULES = [
  "Use at least 6 characters",
  "Choose one different from your current password",
  "Enter the same new password twice",
];

const revealMotion = (delay, reducedMotion) =>
  reducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.24, delay, ease: [0.22, 1, 0.36, 1] },
      };

const toggleClassName =
  "rounded-control p-1.5 text-neutral-400 transition-colors hover:bg-primary-50 hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500";

export const ChangePasswordPage = () => {
  const reducedMotion = useReducedMotion();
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
          <motion.div {...revealMotion(0.05, reducedMotion)} className="min-w-0">
            <AnimatedCard className="max-w-lg lg:max-w-none">
              <NoticeBanner
                message={status.message}
                tone={status.type === "success" ? "success" : "error"}
                onDismiss={() => setStatus({ type: "", message: "" })}
                className="mb-5"
              />

              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <motion.div {...revealMotion(0.08, reducedMotion)}>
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
                  {...revealMotion(0.12, reducedMotion)}
                  className="border-t border-dashed border-outline pt-5"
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

                <motion.div {...revealMotion(0.16, reducedMotion)}>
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
                  {...revealMotion(0.2, reducedMotion)}
                  className="border-t border-neutral-100 pt-5"
                >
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
                </motion.div>
              </form>
            </AnimatedCard>
          </motion.div>

          {/* Password guidance */}
          <motion.aside
            {...revealMotion(0.1, reducedMotion)}
            className="max-w-lg rounded-card border border-primary-200/80 bg-surface p-6 shadow-card lg:max-w-none"
          >
            <div
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-control bg-primary-50 text-primary-700 ring-1 ring-primary-100"
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold tracking-tight text-content">
              Password requirements
            </h2>
            <p className="mt-1 text-xs text-content-muted">
              Keep your staff account protected with a unique password.
            </p>
            <ul className="mt-4 space-y-3">
              {PASSWORD_RULES.map((rule) => (
                <li
                  key={rule}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-neutral-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </motion.aside>
        </div>
      </div>
    </PageTransition>
  );
};
