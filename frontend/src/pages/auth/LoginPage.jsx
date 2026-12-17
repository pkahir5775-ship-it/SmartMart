import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// UI-only animation settings
const revealMotion = (delay) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] },
});

export const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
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
      <motion.div key={mode} {...revealMotion(0)} className="mb-7">
        <motion.div
          aria-hidden="true"
          initial={{ scale: 0.6, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          whileHover={{ scale: 1.08, rotate: -6 }}
          transition={{ type: "spring", stiffness: 350, damping: 18 }}
          className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-600 text-white shadow-lg ring-1 shadow-indigo-500/30 ring-white/20 ring-inset"
        >
          {mode === "setup" ? (
            <ShieldPlus className="h-6 w-6" />
          ) : (
            <Lock className="h-5 w-5" />
          )}
        </motion.div>
        <h2 className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-800 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-3xl">
          {mode === "setup" ? "Create Initial Admin" : "Sign in to SmartMart"}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          {mode === "setup"
            ? "One-time setup for the store owner account."
            : "Enter your staff email and password to continue."}
        </p>
      </motion.div>

      <AnimatePresence mode="wait">
        {serverError && (
          <motion.div
            key="auth-error"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="mb-5 flex items-center gap-3 rounded-2xl border border-rose-200/80 bg-gradient-to-r from-rose-50 to-orange-50 px-4 py-3 text-sm font-medium text-rose-700 shadow-sm shadow-rose-500/10"
            role="alert"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-md shadow-rose-500/30">
              <AlertCircle className="h-4 w-4" />
            </span>
            <span className="min-w-0 break-words">{serverError}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {mode === "setup" && (
          <motion.div {...revealMotion(0.05)}>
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

        <motion.div {...revealMotion(0.1)}>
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

        <motion.div {...revealMotion(0.16)}>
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
                className="rounded-lg p-1.5 text-slate-400 transition-all duration-200 hover:bg-indigo-50 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-90"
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

        <motion.div {...revealMotion(0.22)} className="pt-1">
          <div className="rounded-xl transition-all duration-200 has-[button:enabled]:shadow-lg has-[button:enabled]:shadow-indigo-500/25 has-[button:enabled]:hover:-translate-y-0.5 has-[button:enabled]:hover:shadow-xl has-[button:enabled]:hover:shadow-indigo-500/35 has-[button:enabled]:active:translate-y-0">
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
          </div>
        </motion.div>
      </form>

      {!adminExists && (
        <motion.div
          {...revealMotion(0.28)}
          className="mt-6 border-t border-slate-200/80 pt-5 text-center"
        >
          <motion.button
            type="button"
            onClick={toggleMode}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50/70 px-4 py-2 text-xs font-semibold text-indigo-700 transition-all hover:border-indigo-200 hover:bg-indigo-50 hover:shadow-md hover:shadow-indigo-500/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ShieldPlus className="h-4 w-4" />
            {mode === "setup"
              ? "Back to Staff Sign In"
              : "First time here? Create Initial Admin"}
          </motion.button>
        </motion.div>
      )}

      {mode === "login" && (
        <motion.p
          {...revealMotion(0.32)}
          className="mt-5 rounded-2xl border border-slate-200/70 bg-slate-50/80 px-4 py-3 text-center text-sm text-slate-600"
        >
          Need a staff account?{" "}
          <Link
            to="/signup"
            className="rounded font-semibold text-indigo-600 underline-offset-4 transition-colors hover:text-violet-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Request access
          </Link>
        </motion.p>
      )}
    </div>
  );
};
