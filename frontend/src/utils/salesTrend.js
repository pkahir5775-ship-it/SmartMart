export const formatSalesTrendBucket = (value, granularity) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  if (granularity === "monthly") {
    return new Intl.DateTimeFormat("en-IN", {
      month: "short",
      year: "2-digit",
      timeZone: "Asia/Kolkata"
    }).format(date);
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    ...(granularity === "weekly" ? { year: "2-digit" } : {}),
    timeZone: "Asia/Kolkata"
  }).format(date);
};
