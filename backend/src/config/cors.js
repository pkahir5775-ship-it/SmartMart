import { env } from "./env.js";

export const allowedClientOrigins = [
  env.clientUrl,
  "https://smart-mart-kappa.vercel.app"
];
const allowedOrigins = new Set(allowedClientOrigins);

export const corsOptions = {
  origin: (origin, callback) => {
    // Allow server tools, configured CLIENT_URL, and the production frontend.
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }
    const error = new Error("Origin is not allowed by CORS");
    error.statusCode = 403;
    return callback(error);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
};

// import { env } from "./env.js";

// const allowedOrigins = [env.clientUrl];

// export const corsOptions = {
//   origin: (origin, callback) => {
//     // Allow same-origin/server tools (no origin)
//     if (!origin || allowedOrigins.includes(origin)) {
//       return callback(null, true);
//     }

//     const error = new Error("Origin is not allowed by CORS");
//     error.statusCode = 403;
//     return callback(error);
//   },
//   credentials: true,
//   methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
//   allowedHeaders: ["Content-Type", "Authorization"],
// };
