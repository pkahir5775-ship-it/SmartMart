import { z } from "zod";
import { ROLES } from "../constants/roles.js";

const emailField = z
  .string({ required_error: "Email is required" })
  .trim()
  .min(1, "Email is required")
  .email("Please enter a valid email address")
  .transform((val) => val.toLowerCase());

const passwordField = z
  .string({ required_error: "Password is required" })
  .min(6, "Password must be at least 6 characters")
  .max(128, "Password must not exceed 128 characters");

const signupPasswordField = z
  .string({ required_error: "Password is required" })
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must not exceed 128 characters")
  .refine((value) => /[a-z]/.test(value), "Password must include a lowercase letter")
  .refine((value) => /[A-Z]/.test(value), "Password must include an uppercase letter")
  .refine((value) => /\d/.test(value), "Password must include a number");

const mobileField = z
  .string({ required_error: "Mobile number is required" })
  .regex(
    /^[0-9]{10}$/,
    "Mobile number must be exactly 10 digits (0-9), with no spaces or country code"
  );

export const signupSchema = z
  .object({
    name: z
      .string({ required_error: "Name is required" })
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name must not exceed 80 characters"),
    mobile: mobileField,
    email: emailField,
    password: signupPasswordField,
    confirmPassword: z.string().min(1, "Confirm your password"),
    role: z.enum([ROLES.CASHIER, ROLES.STORE_MANAGER], {
      error: "Select Cashier or Store Manager"
    })
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match"
  });

export const setupAdminSchema = z.object({
  name: z
    .string({ required_error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name must not exceed 80 characters"),
  email: emailField,
  password: passwordField
});

export const loginSchema = z.object({
  email: emailField,
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password is required")
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ required_error: "Current password is required" })
      .min(1, "Current password is required"),
    newPassword: passwordField
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from current password",
    path: ["newPassword"]
  });
