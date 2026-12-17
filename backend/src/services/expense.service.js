import mongoose from "mongoose";
import { Expense } from "../models/Expense.js";
import { ApiError } from "../utils/ApiError.js";
import { buildAuditChanges, recordAuditLog } from "./auditLog.service.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const dateFilter = ({ dateFrom = "", dateTo = "" }) => {
  const filter = {};
  if (dateFrom || dateTo) filter.expenseDate = {};
  if (dateFrom) {
    filter.expenseDate.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
  }
  if (dateTo) {
    const exclusiveEnd = new Date(`${dateTo}T00:00:00.000Z`);
    exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
    filter.expenseDate.$lt = exclusiveEnd;
  }
  return filter;
};

const toPlainExpense = (expense) =>
  typeof expense?.toObject === "function" ? expense.toObject() : expense;

export const getExpenses = async ({
  search = "",
  category = "all",
  dateFrom = "",
  dateTo = "",
  page = 1,
  limit = 20
} = {}) => {
  const filter = dateFilter({ dateFrom, dateTo });
  if (category !== "all") filter.category = category;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { title: pattern },
      { paidTo: pattern },
      { referenceNumber: pattern },
      { description: pattern }
    ];
  }

  const skip = (page - 1) * limit;
  const [expenses, total] = await Promise.all([
    Expense.find(filter)
      .sort({ expenseDate: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Expense.countDocuments(filter)
  ]);
  return {
    expenses,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const createExpense = async ({ payload, actor }) => {
  const [expense] = await Expense.create([
    {
      ...payload,
      expenseDate: new Date(`${payload.expenseDate}T00:00:00.000Z`),
      createdBy: actor._id,
      updatedBy: actor._id
    }
  ]);
  await recordAuditLog({
    actor,
    action: "create",
    module: "expenses",
    recordId: expense._id,
    recordReference: expense.title,
    summary: "Operating expense created",
    changes: buildAuditChanges("expenses", {}, expense)
  });
  return toPlainExpense(expense);
};

export const updateExpense = async ({ expenseId, payload, actor }) => {
  if (!mongoose.isValidObjectId(expenseId)) {
    throw new ApiError(400, "Invalid expense ID.");
  }
  const expense = await Expense.findById(expenseId);
  if (!expense) throw new ApiError(404, "Expense not found.");

  const before = toPlainExpense(expense);
  const updates = { ...payload, updatedBy: actor._id };
  if (payload.expenseDate) {
    updates.expenseDate = new Date(`${payload.expenseDate}T00:00:00.000Z`);
  }
  Object.assign(expense, updates);
  await expense.save();
  await recordAuditLog({
    actor,
    action: "update",
    module: "expenses",
    recordId: expense._id,
    recordReference: expense.title,
    summary: "Operating expense updated",
    changes: buildAuditChanges("expenses", before, expense)
  });
  return toPlainExpense(expense);
};

export const deleteExpense = async ({ expenseId, actor }) => {
  if (!mongoose.isValidObjectId(expenseId)) {
    throw new ApiError(400, "Invalid expense ID.");
  }
  const expense = await Expense.findById(expenseId);
  if (!expense) throw new ApiError(404, "Expense not found.");
  const deleted = await Expense.findByIdAndDelete(expenseId);
  await recordAuditLog({
    actor,
    action: "delete",
    module: "expenses",
    recordId: expense._id,
    recordReference: expense.title,
    summary: "Operating expense deleted",
    changes: buildAuditChanges("expenses", expense, {})
  });
  return toPlainExpense(deleted || expense);
};
