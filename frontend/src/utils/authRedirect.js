const ROLE_LANDING_REDIRECTS = new Set(["/analytics", "/reports"]);

export const getPostLoginRedirect = (requestedPath) => {
  const normalizedPath = requestedPath?.replace(/\/+$/, "") || "/";
  return ROLE_LANDING_REDIRECTS.has(normalizedPath)
    ? "/"
    : requestedPath || "/";
};
