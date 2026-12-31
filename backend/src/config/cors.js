import { env } from "./env.js";

const developmentOrigins =
  env.nodeEnv === "production"
    ? []
    : ["http://localhost:5173", "http://127.0.0.1:5173"];
const isLocalOrigin = (origin) => {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(
      new URL(origin).hostname
    );
  } catch {
    return false;
  }
};
const configuredClientOrigins =
  env.nodeEnv === "production" && isLocalOrigin(env.clientUrl)
    ? []
    : [env.clientUrl];

export const allowedClientOrigins = [
  ...developmentOrigins,
  ...configuredClientOrigins,
  "https://smart-mart-kappa.vercel.app",
  "https://smart-mart-redf9vl3n-preet-c7de.vercel.app"
];
const allowedOrigins = new Set(allowedClientOrigins);
const smartMartPreviewHostname =
  /^smart-mart-(?:[a-z0-9]+|git-[a-z0-9-]+)-preet-c7de\.vercel\.app$/;

const isSmartMartPreviewOrigin = (origin) => {
  try {
    const url = new URL(origin);
    return (
      url.protocol === "https:" &&
      url.origin === origin &&
      smartMartPreviewHostname.test(url.hostname)
    );
  } catch {
    return false;
  }
};

export const corsOptions = {
  origin: (origin, callback) => {
    if (
      !origin ||
      allowedOrigins.has(origin) ||
      isSmartMartPreviewOrigin(origin)
    ) {
      return callback(null, true);
    }
    const error = new Error("Origin is not allowed by CORS");
    error.statusCode = 403;
    return callback(error);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
  // Cache preflight requests for 24 hours
  maxAge: 86400,
};
