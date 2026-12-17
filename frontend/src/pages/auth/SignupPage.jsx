import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
  UserPlus,
} from "lucide-react";
import { signupUser } from "../../api/auth.api";
import { Button } from "../../components/common/Button";
import { Input } from "../../components/common/Input";
import { Select } from "../../components/common/Select";
import { validateSignupForm } from "../../utils/signupValidation";

const ROLES = [
  { value: "Cashier", label: "Cashier" },
  { value: "StoreManager", label: "Store Manager" },
];

const INITIAL_FORM = {
  name: "",
  mobile: "",
  email: "",
  password: "",
  confirmPassword: "",
  role: "",
};

const MOBILE_ERROR =
  "Mobile number must be exactly 10 digits (0–9), with no spaces or country code.";

// UI-only animation settings
const revealMotion = (delay) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] },
});

export const SignupPage = () => {
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
    setServerError("");
  };

  const handleMobileChange = (event) => {
    const value = event.target.value;
    if (!/^[0-9]{0,10}$/.test(value)) {
      setFieldErrors((current) => ({ ...current, mobile: MOBILE_ERROR }));
      setServerError("");
      return;
    }

    setForm((current) => ({ ...current, mobile: value }));
    setFieldErrors((current) => ({ ...current, mobile: "" }));
    setServerError("");
  };

  const handleMobilePaste = (event) => {
    const input = event.currentTarget;
    const pastedText = event.clipboardData.getData("text");
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const nextValue =
      input.value.slice(0, start) + pastedText + input.value.slice(end);

    if (!/^[0-9]{0,10}$/.test(nextValue)) {
      event.preventDefault();
      setFieldErrors((current) => ({ ...current, mobile: MOBILE_ERROR }));
      setServerError("");
    }
  };

  const validate = () => {
    const errors = validateSignupForm(form);
    if (fieldErrors.mobile) {
      errors.mobile = fieldErrors.mobile;
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setServerError("");
    try {
      await signupUser({
        ...form,
        name: form.name.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim().toLowerCase(),
      });
      setSubmitted(true);
      setForm(INITIAL_FORM);
    } catch (error) {
      setServerError(
        error.message || "Unable to submit your registration request.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // UI-only: the same status messages are rendered twice. The original spot
  // (above the form) is kept for sm+ screens. On phones the form is long, so
  // the messages are shown right above the submit button where the user is.
  const errorAlert = (visibility) => (
    <motion.div
      key="signup-error"
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`mb-3 items-center gap-2.5 rounded-xl border border-rose-200/80 bg-gradient-to-r from-rose-50 to-orange-50 px-3 py-2 text-xs font-medium text-rose-700 shadow-sm shadow-rose-500/10 sm:text-sm ${visibility}`}
      role="alert"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500 text-white shadow-md shadow-rose-500/30">
        <AlertCircle className="h-4 w-4" />
      </span>
      <span className="min-w-0 break-words">{serverError}</span>
    </motion.div>
  );

  const successAlert = (visibility) => (
    <motion.div
      key="signup-success"
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={`mb-3 items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-teal-50 px-3 py-2 text-xs font-medium text-emerald-800 shadow-sm shadow-emerald-500/10 sm:text-sm ${visibility}`}
      role="status"
    >
      <motion.span
        initial={{ scale: 0, rotate: -45 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{
          type: "spring",
          stiffness: 400,
          damping: 16,
          delay: 0.1,
        }}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white shadow-md shadow-emerald-500/30"
      >
        <CheckCircle2 className="h-4 w-4" />
      </motion.span>
      <span>
        Your registration request has been submitted. Please wait for Admin
        approval.
      </span>
    </motion.div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto w-full max-w-2xl pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {/* Compact header: icon beside title */}
        <motion.div
          {...revealMotion(0)}
          className="mb-4 flex items-center gap-3 sm:mb-5"
        >
          <motion.div
            aria-hidden="true"
            initial={{ scale: 0.6, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            whileHover={{ scale: 1.08, rotate: -6 }}
            transition={{ type: "spring", stiffness: 350, damping: 18 }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-600 text-white shadow-lg ring-1 shadow-indigo-500/30 ring-white/20 ring-inset sm:h-11 sm:w-11 sm:rounded-2xl"
          >
            <UserPlus className="h-5 w-5" />
          </motion.div>
          <div className="min-w-0">
            <h1 className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-800 bg-clip-text text-xl font-bold tracking-tight text-transparent sm:text-2xl">
              Create a staff account
            </h1>
            <p className="mt-0.5 text-xs leading-snug text-slate-500 sm:text-sm">
              Register as a Cashier or Store Manager. Admin approval is required
              before sign in.
            </p>
          </div>
        </motion.div>

        {/* Status messages for sm+ screens (original position) */}
        <AnimatePresence mode="wait">
          {serverError && errorAlert("hidden sm:flex")}
          {submitted && successAlert("hidden sm:flex")}
        </AnimatePresence>

        {/* One column on phones; two columns from sm up (unchanged) */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="grid grid-cols-1 gap-y-3.5 sm:grid-flow-row sm:grid-cols-2 sm:gap-x-4 sm:gap-y-3"
        >
          <motion.div {...revealMotion(0.04)} className="sm:col-span-1">
            <Input
              id="signup-name"
              label="Full Name"
              placeholder="Your full name"
              icon={User}
              autoComplete="name"
              value={form.name}
              onChange={handleChange("name")}
              error={fieldErrors.name}
              required
            />
          </motion.div>
          <motion.div {...revealMotion(0.07)}>
            <Input
              id="signup-mobile"
              type="tel"
              label="Mobile Number"
              placeholder="9876543210"
              icon={Phone}
              autoComplete="off"
              inputMode="numeric"
              maxLength={10}
              pattern="[0-9]{10}"
              value={form.mobile}
              onChange={handleMobileChange}
              onPaste={handleMobilePaste}
              error={fieldErrors.mobile}
              required
            />
          </motion.div>
          <motion.div {...revealMotion(0.1)} className="sm:col-span-1">
            <Input
              id="signup-email"
              type="email"
              label="Email Address"
              placeholder="you@example.com"
              icon={Mail}
              autoComplete="email"
              value={form.email}
              onChange={handleChange("email")}
              error={fieldErrors.email}
              required
            />
          </motion.div>
          <motion.div {...revealMotion(0.13)}>
            <Select
              id="signup-role"
              label="Requested Role"
              placeholder="Choose your role"
              options={ROLES}
              value={form.role}
              onChange={handleChange("role")}
              error={fieldErrors.role}
              required
            />
          </motion.div>
          <motion.div {...revealMotion(0.16)}>
            <Input
              id="signup-password"
              type="password"
              label="Password"
              placeholder="At least 12 characters"
              icon={Lock}
              autoComplete="new-password"
              value={form.password}
              onChange={handleChange("password")}
              error={fieldErrors.password}
              required
            />
          </motion.div>
          <motion.div {...revealMotion(0.19)}>
            <Input
              id="signup-confirm-password"
              type="password"
              label="Confirm Password"
              placeholder="Re-enter your password"
              icon={Lock}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={handleChange("confirmPassword")}
              error={fieldErrors.confirmPassword}
              required
            />
          </motion.div>
          <motion.div {...revealMotion(0.22)} className="pt-1 sm:col-span-2">
            {/* Status messages for phones, shown right above the button */}
            <AnimatePresence mode="wait">
              {serverError && errorAlert("flex sm:hidden")}
              {submitted && successAlert("flex sm:hidden")}
            </AnimatePresence>

            <div className="rounded-xl transition-all duration-200 has-[button:enabled]:shadow-lg has-[button:enabled]:shadow-indigo-500/25 has-[button:enabled]:hover:-translate-y-0.5 has-[button:enabled]:hover:shadow-xl has-[button:enabled]:hover:shadow-indigo-500/35 has-[button:enabled]:active:translate-y-0">
              <Button
                type="submit"
                size="lg"
                disabled={submitting}
                className="w-full"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "Submitting request..." : "Submit Registration"}
              </Button>
            </div>
          </motion.div>
        </form>

        <motion.p
          {...revealMotion(0.26)}
          className="mt-4 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-3 text-center text-xs text-slate-600 sm:mt-3 sm:py-2 sm:text-sm"
        >
          Already registered?{" "}
          <Link
            to="/login"
            className="inline-flex min-h-8 items-center rounded font-semibold text-indigo-600 underline-offset-4 transition-colors hover:text-violet-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:min-h-0"
          >
            Sign in
          </Link>
        </motion.p>
      </div>
    </MotionConfig>
  );
};
