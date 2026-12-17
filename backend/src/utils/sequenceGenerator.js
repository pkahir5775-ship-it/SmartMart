import { Counter } from "../models/Counter.js";

const formatDatePart = (date = new Date()) => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}${mm}${dd}`;
};

/**
 * Generates collision-free sequential document numbers (e.g., PO-20261201-0001).
 */
export const generateSequenceNumber = async (prefix, session = null) => {
  const datePart = formatDatePart();
  const key = `${prefix}-${datePart}`;

  const counter = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    {
      upsert: true,
      new: true,
      ...(session ? { session } : {})
    }
  );

  const padded = String(counter.seq).padStart(4, "0");
  return `${key}-${padded}`;
};
