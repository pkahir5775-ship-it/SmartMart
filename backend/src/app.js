import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { corsOptions } from "./config/cors.js";
import apiRouter from "./routes/index.js";
import { notFoundHandler } from "./middleware/notFound.middleware.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { env } from "./config/env.js";

const app = express();

// Security & HTTP middleware
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", "https://checkout.razorpay.com"],
        frameSrc: [
          "'self'",
          "https://api.razorpay.com",
          "https://checkout.razorpay.com"
        ],
        connectSrc: [
          "'self'",
          "https://api.razorpay.com",
          "https://checkout.razorpay.com"
        ]
      }
    },
    // Enable HSTS in production
    hsts: env.nodeEnv === "production"
      ? {
          maxAge: 31536000, // 1 year
          includeSubDomains: true,
          preload: true
        }
      : false
  })
);
app.use(cors(corsOptions));
if (env.trustProxy > 0) {
  app.set("trust proxy", env.trustProxy);
}

// Global rate limiter (less restrictive)
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

// Stricter rate limits for sensitive endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, statusCode: 429, message: "Too many authentication attempts. Please try again later." }
});

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, statusCode: 429, message: "Too many checkout attempts. Please try again later." }
});

app.use(
  "/api/v1/payments/webhook",
  express.raw({ type: "application/json", limit: "1mb" })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// API Routes
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "SmartMart API server",
  });
});

// Apply stricter rate limits before auth routes
app.use("/api/v1/auth", authLimiter);
app.use("/api/v1/sales/checkout", checkoutLimiter);

app.use("/api/v1", apiRouter);

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
