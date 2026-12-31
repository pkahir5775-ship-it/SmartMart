import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldPlus,
  User,
} from "lucide-react";
import { getSetupStatus } from "../../api/auth.api";
import { useAuthStore } from "../../store/useAuthStore";
import { Input } from "../../components/common/Input";
import { Button } from "../../components/common/Button";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { getPostLoginRedirect } from "../../utils/authRedirect";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// UI-only animation settings
const revealMotion = (delay, reducedMotion) =>
  reducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.28, delay, ease: [0.22, 1, 0.36, 1] },
      };

export const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const login = useAuthStore((state) => state.login);
  const setupAdmin = useAuthStore((state) => state.setupAdmin);

  const [mode, setMode] = useState("login"); // "login" | "setup"
  const [adminExists, setAdminExists] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = getPostLoginRedirect(location.state?.from?.pathname);

  useEffect(() => {
    let active = true;
    getSetupStatus()
      .then((res) => {
        if (active) {
          setAdminExists(Boolean(res.data?.adminExists));
        }
      })
      .catch(() => {
        // Keep setup hidden if database/backend is offline
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
    if (serverError) {
      setServerError("");
    }
  };

  const validate = () => {
    const errors = {};
    if (mode === "setup" && form.name.trim().length < 2) {
      errors.name = "Full name must be at least 2 characters";
    }
    if (!form.email.trim()) {
      errors.email = "Email address is required";
    } else if (!EMAIL_REGEX.test(form.email.trim())) {
      errors.email = "Enter a valid email address";
    }
    if (!form.password) {
      errors.password = "Password is required";
    } else if (mode === "setup" && form.password.length < 6) {
      errors.password = "Password must be at least 6 characters";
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
      if (mode === "setup") {
        await setupAdmin({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        });
      } else {
        await login({
          email: form.email.trim(),
          password: form.password,
        });
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(err.message || "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMode = () => {
    setMode((prev) => (prev === "login" ? "setup" : "login"));
    setFieldErrors({});
    setServerError("");
  };

  return (
    <div className="w-full">
      <motion.div key={mode} {...revealMotion(0, reducedMotion)} className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-50 to-primary-200/80 text-primary-700 ring-1 ring-inset ring-primary-200/70 shadow-xs"
          >
            {mode === "setup" ? (
              <ShieldPlus className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-neutral-600">
            <span
              className="h-1.5 w-1.5 rounded-full bg-primary-600"
              aria-hidden="true"
            />
            {mode === "setup" ? "First-Time Setup" : "Staff Portal"}
          </span>
        </div>

        <h2 className="text-[1.5rem] font-bold leading-tight tracking-[-0.025em] text-content">
          {mode === "setup" ? "Create Initial Admin" : "Sign in to SmartMart"}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-content-muted">
          {mode === "setup"
            ? "One-time setup for the store owner account."
            : "Enter your staff email and password to continue."}
        </p>
      </motion.div>

      <NoticeBanner message={serverError} tone="error" className="mb-4" />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {mode === "setup" && (
          <motion.div {...revealMotion(0.04, reducedMotion)}>
            <Input
              id="name"
              type="text"
              label="Full Name"
              placeholder="Store Owner Name"
              icon={User}
              value={form.name}
              onChange={handleChange("name")}
              error={fieldErrors.name}
              autoComplete="name"
              className="h-11 bg-surface-muted/50 focus:bg-surface"
            />
          </motion.div>
        )}

        <motion.div {...revealMotion(0.06, reducedMotion)}>
          <Input
            id="email"
            type="email"
            label="Email Address"
            placeholder="staff@smartmart.com"
            icon={Mail}
            value={form.email}
            onChange={handleChange("email")}
            error={fieldErrors.email}
            autoComplete="email"
            className="h-11 bg-surface-muted/50 focus:bg-surface"
          />
        </motion.div>

        <motion.div {...revealMotion(0.1, reducedMotion)} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="password"
              className="block text-xs font-medium text-neutral-700"
            >
              Password
            </label>
            {mode === "login" && (
              <span className="text-[11px] font-medium text-content-muted">
                Reset via Store Admin
              </span>
            )}
          </div>
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            icon={Lock}
            value={form.password}
            onChange={handleChange("password")}
            error={fieldErrors.password}
            autoComplete={
              mode === "setup" ? "new-password" : "current-password"
            }
            className="h-11 bg-surface-muted/50 focus:bg-surface"
            rightElement={
              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-primary-50 hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </motion.button>
            }
          />
        </motion.div>

        <motion.div {...revealMotion(0.14, reducedMotion)} className="pt-1.5">
          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="group h-11.5 w-full text-[15px] font-semibold"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {submitting
                ? mode === "setup"
                  ? "Creating Admin..."
                  : "Signing in..."
                : mode === "setup"
                  ? "Create Admin Account"
                  : "Sign In"}
            </span>
            {!submitting && (
              <ArrowRight
                className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            )}
          </Button>
        </motion.div>
      </form>

      {!adminExists && (
        <motion.div
          {...revealMotion(0.18, reducedMotion)}
          className="mt-5 border-t border-outline pt-4 text-center"
        >
          <button
            type="button"
            onClick={toggleMode}
            className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-primary-50 px-4 py-2 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-100/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <ShieldPlus className="h-4 w-4" />
            {mode === "setup"
              ? "Back to Staff Sign In"
              : "First time here? Create Initial Admin"}
          </button>
        </motion.div>
      )}

      {mode === "login" && (
        <motion.div
          {...revealMotion(0.2, reducedMotion)}
          className="mt-5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-xl border border-outline/80 bg-surface-muted/80 px-4 py-3 text-center text-[13px] text-neutral-600"
        >
          <span>Need a staff account?</span>
          <Link
            to="/signup"
            className="group inline-flex items-center gap-1 whitespace-nowrap rounded font-semibold text-primary-700 transition-colors hover:text-primary-800 hover:underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            Request access
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </motion.div>
      )}
    </div>
  );
};
