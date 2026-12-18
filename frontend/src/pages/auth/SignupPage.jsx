import { useState } from "react";
import { Link } from "react-router-dom";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import {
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
import { NoticeBanner } from "../../components/common/NoticeBanner";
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
const revealMotion = (delay, reducedMotion) =>
  reducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.26, delay, ease: [0.22, 1, 0.36, 1] },
      };

export const SignupPage = () => {
  const reducedMotion = useReducedMotion();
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
    <NoticeBanner
      message={serverError}
      tone="error"
      className={`mb-3 ${visibility}`}
    />
  );

  const successAlert = (visibility) => (
    <NoticeBanner
      message={
        submitted
          ? "Your registration request has been submitted. Please wait for Admin approval."
          : ""
      }
      tone="success"
      className={`mb-3 ${visibility}`}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto w-full max-w-2xl pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {/* Compact header: icon beside title */}
        <motion.div
          {...revealMotion(0, reducedMotion)}
          className="mb-4 flex items-center gap-3 sm:mb-5"
        >
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-card bg-primary-50 text-primary-700 ring-1 ring-primary-100"
          >
            <UserPlus className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-content sm:text-2xl">
              Create a staff account
            </h1>
            <p className="mt-0.5 text-xs leading-snug text-content-muted sm:text-sm">
              Register as a Cashier or Store Manager. Admin approval is required
              before sign in.
            </p>
          </div>
        </motion.div>

        {/* Status messages for sm+ screens (original position) */}
        {serverError && errorAlert("hidden sm:flex")}
        {submitted && successAlert("hidden sm:flex")}

        {/* One column on phones; two columns from sm up (unchanged) */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="grid grid-cols-1 gap-y-3.5 sm:grid-flow-row sm:grid-cols-2 sm:gap-x-4 sm:gap-y-3"
        >
          <motion.div {...revealMotion(0.04, reducedMotion)} className="sm:col-span-1">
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
          <motion.div {...revealMotion(0.06, reducedMotion)}>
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
          <motion.div {...revealMotion(0.08, reducedMotion)} className="sm:col-span-1">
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
          <motion.div {...revealMotion(0.1, reducedMotion)}>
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
          <motion.div {...revealMotion(0.12, reducedMotion)}>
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
          <motion.div {...revealMotion(0.14, reducedMotion)}>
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
          <motion.div {...revealMotion(0.16, reducedMotion)} className="pt-1 sm:col-span-2">
            {/* Status messages for phones, shown right above the button */}
            {serverError && errorAlert("flex sm:hidden")}
            {submitted && successAlert("flex sm:hidden")}

            <Button
              type="submit"
              size="lg"
              disabled={submitting}
              className="w-full"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Submitting request..." : "Submit Registration"}
            </Button>
          </motion.div>
        </form>

        <motion.p
          {...revealMotion(0.2, reducedMotion)}
          className="mt-4 rounded-control border border-outline bg-surface-muted px-3 py-3 text-center text-xs text-neutral-600 sm:mt-3 sm:py-2.5 sm:text-sm"
        >
          Already registered?{" "}
          <Link
            to="/login"
            className="inline-flex min-h-8 items-center rounded font-semibold text-primary-700 underline-offset-4 transition-colors hover:text-primary-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:min-h-0"
          >
            Sign in
          </Link>
        </motion.p>
      </div>
    </MotionConfig>
  );
};
