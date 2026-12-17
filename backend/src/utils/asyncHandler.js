/**
 * Wraps async Express route handlers and forwards rejected promises to Express error middleware.
 */
export const asyncHandler = (requestHandler) => (req, res, next) => {
  Promise.resolve(requestHandler(req, res, next)).catch(next);
};
