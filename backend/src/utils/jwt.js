import jwt from "jsonwebtoken";
import { env, isConfiguredValue } from "../config/env.js";
import { ApiError } from "./ApiError.js";

const assertJwtConfigured = () => {
  if (!isConfiguredValue(env.jwtSecret)) {
    throw new ApiError(500, "JWT_SECRET is not configured on the server.");
  }
};

export const signAccessToken = (user) => {
  assertJwtConfigured();

  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role
    },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn
    }
  );
};

export const verifyAccessToken = (token) => {
  assertJwtConfigured();
  return jwt.verify(token, env.jwtSecret);
};
