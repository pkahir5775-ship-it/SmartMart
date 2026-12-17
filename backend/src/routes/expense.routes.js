import { Router } from "express";
import * as expenseController from "../controllers/expense.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  createExpenseSchema,
  expenseIdParamsSchema,
  expensesQuerySchema,
  updateExpenseSchema
} from "../validators/expense.validator.js";

const router = Router();

router.use(verifyJWT, requireAdmin);

router.get(
  "/",
  validateRequest(expensesQuerySchema, "query"),
  expenseController.getExpenses
);
router.post(
  "/",
  validateRequest(createExpenseSchema),
  expenseController.createExpense
);
router.put(
  "/:expenseId",
  validateRequest(expenseIdParamsSchema, "params"),
  validateRequest(updateExpenseSchema),
  expenseController.updateExpense
);
router.delete(
  "/:expenseId",
  validateRequest(expenseIdParamsSchema, "params"),
  expenseController.deleteExpense
);

export default router;
