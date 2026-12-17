import assert from "node:assert/strict";
import test from "node:test";
import { validateSignupForm } from "./signupValidation.js";

const validForm = {
  name: "Riya Sharma",
  mobile: "9876543210",
  email: "riya@example.com",
  password: "SmartMartPass1",
  confirmPassword: "SmartMartPass1",
  role: "Cashier"
};

test("accepts valid cashier and store manager registration forms", () => {
  assert.deepEqual(validateSignupForm(validForm), {});
  assert.deepEqual(
    validateSignupForm({ ...validForm, role: "StoreManager" }),
    {}
  );
});

test("rejects malformed contact details, weak or mismatched passwords, and Admin role", () => {
  const errors = validateSignupForm({
    ...validForm,
    mobile: "abc",
    email: "invalid",
    password: "weak",
    confirmPassword: "different",
    role: "Admin"
  });

  assert.ok(errors.mobile);
  assert.ok(errors.email);
  assert.ok(errors.password);
  assert.ok(errors.confirmPassword);
  assert.ok(errors.role);
});

test("accepts only exactly ten ASCII digits for a mobile number", () => {
  for (const mobile of [
    "987654321",
    "98765432101",
    "98765abc10",
    "98765@3210",
    "+919876543210",
    ""
  ]) {
    assert.ok(
      validateSignupForm({ ...validForm, mobile }).mobile,
      `${JSON.stringify(mobile)} should be rejected`
    );
  }
  assert.equal(validateSignupForm(validForm).mobile, undefined);
});
