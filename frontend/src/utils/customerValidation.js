const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^[0-9]{10}$/;

export const validateCustomerProfile = (customer) => {
  const errors = {};
  const name = customer.name.trim();
  const mobile = customer.mobile.trim();
  const email = customer.email.trim();
  const address = customer.address.trim();

  if (name.length < 2 || name.length > 120) {
    errors.name = "Name must be between 2 and 120 characters.";
  }
  if (!MOBILE_PATTERN.test(mobile)) {
    errors.mobile = "Enter a valid 10-digit mobile number.";
  }
  if (email && (email.length > 254 || !EMAIL_PATTERN.test(email))) {
    errors.email = "Enter a valid email address.";
  }
  if (address.length > 250) {
    errors.address = "Address must be 250 characters or fewer.";
  }
  return errors;
};
