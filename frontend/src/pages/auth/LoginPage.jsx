import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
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

  const redirectTo = location.state?.from?.pathname || "/";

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
        <div
          aria-hidden="true"
          className="mb-4 flex h-11 w-11 items-center justify-center rounded-card bg-primary-50 text-primary-700 ring-1 ring-primary-100"
        >
          {mode === "setup" ? (
            <ShieldPlus className="h-5 w-5" />
          ) : (
            <Lock className="h-5 w-5" />
          )}
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-content">
          {mode === "setup" ? "Create Initial Admin" : "Sign in to SmartMart"}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-content-muted">
          {mode === "setup"
            ? "One-time setup for the store owner account."
            : "Enter your staff email and password to continue."}
        </p>
      </motion.div>

      <NoticeBanner message={serverError} tone="error" className="mb-5" />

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
            />
          </motion.div>
        )}

        <motion.div {...revealMotion(0.08, reducedMotion)}>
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
          />
        </motion.div>

        <motion.div {...revealMotion(0.12, reducedMotion)}>
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            label="Password"
            placeholder="••••••••"
            icon={Lock}
            value={form.password}
            onChange={handleChange("password")}
            error={fieldErrors.password}
            autoComplete={
              mode === "setup" ? "new-password" : "current-password"
            }
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="rounded-control p-1.5 text-neutral-400 transition-colors hover:bg-primary-50 hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            }
          />
        </motion.div>

        <motion.div {...revealMotion(0.16, reducedMotion)} className="pt-1">
          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="w-full"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting
              ? mode === "setup"
                ? "Creating Admin..."
                : "Signing in..."
              : mode === "setup"
                ? "Create Admin Account"
                : "Sign In"}
          </Button>
        </motion.div>
      </form>

      {!adminExists && (
        <motion.div
          {...revealMotion(0.2, reducedMotion)}
          className="mt-5 border-t border-outline pt-5 text-center"
        >
          <button
            type="button"
            onClick={toggleMode}
            className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-primary-50 px-4 py-2 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-100/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <ShieldPlus className="h-4 w-4" />
            {mode === "setup"
              ? "Back to Staff Sign In"
              : "First time here? Create Initial Admin"}
          </button>
        </motion.div>
      )}

      {mode === "login" && (
        <motion.p
          {...revealMotion(0.24, reducedMotion)}
          className="mt-5 rounded-control border border-outline bg-surface-muted px-4 py-3 text-center text-sm text-neutral-600"
        >
          Need a staff account?{" "}
          <Link
            to="/signup"
            className="rounded font-semibold text-primary-700 underline-offset-4 transition-colors hover:text-primary-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            Request access
          </Link>
        </motion.p>
      )}
    </div>
  );
};
