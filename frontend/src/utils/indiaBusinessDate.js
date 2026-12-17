const INDIA_OFFSET_MS = 330 * 60 * 1000;

export const getIndiaCalendarDate = (date = new Date()) => {
  const indiaDate = new Date(date.getTime() + INDIA_OFFSET_MS);
  return {
    year: indiaDate.getUTCFullYear(),
    month: indiaDate.getUTCMonth() + 1,
    day: indiaDate.getUTCDate()
  };
};

export const getIndiaTodayDate = (date = new Date()) => {
  const { year, month, day } = getIndiaCalendarDate(date);
  return [
    year,
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0")
  ].join("-");
};

export const getIndiaFiscalYearStart = (date = new Date()) => {
  const { year, month } = getIndiaCalendarDate(date);
  return month >= 4 ? year : year - 1;
};
