import { ApiError } from "../utils/ApiError.js";

/**
 * Validates req.body, req.query, or req.params against a Zod schema.
 */
export const validateRequest = (schema, source = "body") => (req, _res, next) => {
  const result = schema.safeParse(req[source]);

  if (!result.success) {
    const formattedErrors = result.error.issues.map((issue) => ({
      field: issue.path.join(".") || source,
      message: issue.message
    }));

    return next(new ApiError(400, "Validation failed", formattedErrors));
  }

  if (source === "query") {
    Object.defineProperty(req, source, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: result.data
    });
  } else {
    req[source] = result.data;
  }
  return next();
};
