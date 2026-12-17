const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9]{10}$/;
const ALLOWED_SIGNUP_ROLES = new Set(["Cashier", "StoreManager"]);

export const validateSignupForm = (form) => {
  const errors = {};
  if (form.name.trim().length < 2) {
    errors.name = "Full name must be at least 2 characters.";
  }
  if (!PHONE_REGEX.test(form.mobile)) {
    errors.mobile = "Mobile number must be exactly 10 digits (0–9), with no spaces or country code.";
  }
  if (!EMAIL_REGEX.test(form.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (form.password.length < 12) {
    errors.password = "Password must be at least 12 characters.";
  } else if (
    !/[a-z]/.test(form.password) ||
    !/[A-Z]/.test(form.password) ||
    !/\d/.test(form.password)
  ) {
    errors.password = "Use an uppercase letter, a lowercase letter, and a number.";
  }
  if (form.confirmPassword !== form.password || !form.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }
  if (!ALLOWED_SIGNUP_ROLES.has(form.role)) {
    errors.role = "Select Cashier or Store Manager.";
  }

  return errors;
};
