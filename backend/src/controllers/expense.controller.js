import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import * as expenseService from "../services/expense.service.js";

export const getExpenses = asyncHandler(async (req, res) => {
  const result = await expenseService.getExpenses(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Expenses retrieved"));
});

export const createExpense = asyncHandler(async (req, res) => {
  const expense = await expenseService.createExpense({
    payload: req.body,
    actor: req.user
  });
  res
    .status(201)
    .json(new ApiResponse(201, { expense }, "Expense created"));
});

export const updateExpense = asyncHandler(async (req, res) => {
  const expense = await expenseService.updateExpense({
    expenseId: req.params.expenseId,
    payload: req.body,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse(200, { expense }, "Expense updated"));
});

export const deleteExpense = asyncHandler(async (req, res) => {
  const expense = await expenseService.deleteExpense({
    expenseId: req.params.expenseId,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse(200, { expense }, "Expense deleted"));
});
