import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const PLACEHOLDER_VALUES = new Set([
  "",
  "your_mongodb_connection_string",
  "your_jwt_secret",
  "your_jwt_refresh_secret",
  "your_cloudinary_cloud_name",
  "your_cloudinary_api_key",
  "your_cloudinary_api_secret",
  "your_smtp_host",
  "your_smtp_user",
  "your_smtp_password",
  "your_smtp_from",
  "your_razorpay_key_id",
  "your_razorpay_key_secret",
  "your_razorpay_webhook_secret"
]);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z
    .string()
    .url()
    .refine((value) => {
      try {
        const parsedUrl = new URL(value);
        return (
          ["http:", "https:"].includes(parsedUrl.protocol) &&
          parsedUrl.origin === value
        );
      } catch {
        return false;
      }
    })
    .default("http://localhost:5173"),
  MONGODB_URI: z.string().default(""),
  MONGODB_MAX_POOL_SIZE: z.coerce.number().int().min(4).max(100).default("20"),
  JWT_SECRET: z.string().default(""),
  JWT_EXPIRES_IN: z.string().min(1).default("1d"),
  JWT_REFRESH_SECRET: z.string().default(""),
  JWT_REFRESH_EXPIRES_IN: z.string().min(1).default("7d"),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  EXPIRY_ALERT_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  STOCK_ALERT_CRON: z.string().min(1).default("0 8 * * *"),
  TRUST_PROXY: z.enum(["0", "1", "2", "3"]).default("0"),
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false"),
  SMTP_USER: z.string().default(""),
  SMTP_PASSWORD: z.string().default(""),
  SMTP_FROM: z.string().default(""),
  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().default("")
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

const rawEnv = parsed.data;

export const isConfiguredValue = (value) =>
  typeof value === "string" && !PLACEHOLDER_VALUES.has(value.trim());

export const env = {
  nodeEnv: rawEnv.NODE_ENV,
  port: rawEnv.PORT,
  clientUrl: rawEnv.CLIENT_URL,
  trustProxy: Number(rawEnv.TRUST_PROXY),
  mongodbUri: rawEnv.MONGODB_URI.trim(),
  mongodbMaxPoolSize: rawEnv.MONGODB_MAX_POOL_SIZE,
  jwtSecret: rawEnv.JWT_SECRET.trim(),
  jwtExpiresIn: rawEnv.JWT_EXPIRES_IN,
  jwtRefreshSecret: rawEnv.JWT_REFRESH_SECRET.trim(),
  jwtRefreshExpiresIn: rawEnv.JWT_REFRESH_EXPIRES_IN,
  bcryptSaltRounds: rawEnv.BCRYPT_SALT_ROUNDS,
  expiryAlertDays: rawEnv.EXPIRY_ALERT_DAYS,
  stockAlertCron: rawEnv.STOCK_ALERT_CRON,
  cloudinaryCloudName: rawEnv.CLOUDINARY_CLOUD_NAME.trim(),
  cloudinaryApiKey: rawEnv.CLOUDINARY_API_KEY.trim(),
  cloudinaryApiSecret: rawEnv.CLOUDINARY_API_SECRET.trim(),
  smtpHost: rawEnv.SMTP_HOST.trim(),
  smtpPort: rawEnv.SMTP_PORT,
  smtpSecure: rawEnv.SMTP_SECURE === "true",
  smtpUser: rawEnv.SMTP_USER.trim(),
  smtpPassword: rawEnv.SMTP_PASSWORD,
  smtpFrom: rawEnv.SMTP_FROM.trim(),
  razorpayKeyId: rawEnv.RAZORPAY_KEY_ID.trim(),
  razorpayKeySecret: rawEnv.RAZORPAY_KEY_SECRET.trim(),
  razorpayWebhookSecret: rawEnv.RAZORPAY_WEBHOOK_SECRET.trim()
};

export const isRazorpayGatewayConfigured = () =>
  isConfiguredValue(env.razorpayKeyId) &&
  /^rzp_test_/.test(env.razorpayKeyId) &&
  isConfiguredValue(env.razorpayKeySecret);

export const isRazorpayWebhookConfigured = () =>
  isConfiguredValue(env.razorpayWebhookSecret);

/**
 * Checks whether required runtime secrets/URIs are configured beyond placeholder values.
 */
export const validateEnv = () => {
  const unconfigured = [];

  if (
    !isConfiguredValue(env.mongodbUri) ||
    !/^mongodb(?:\+srv)?:\/\//.test(env.mongodbUri)
  ) {
    unconfigured.push("MONGODB_URI");
  }
  if (
    !isConfiguredValue(env.jwtSecret) ||
    (env.nodeEnv === "production" && env.jwtSecret.length < 32)
  ) {
    unconfigured.push("JWT_SECRET");
  }
  if (
    !isConfiguredValue(env.jwtRefreshSecret) ||
    (env.nodeEnv === "production" && env.jwtRefreshSecret.length < 32)
  ) {
    unconfigured.push("JWT_REFRESH_SECRET");
  }

  return {
    isValid: unconfigured.length === 0,
    unconfigured: [...new Set(unconfigured)]
  };
};
