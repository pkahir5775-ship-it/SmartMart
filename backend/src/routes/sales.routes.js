import { Router } from "express";
import * as salesController from "../controllers/sales.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import {
  requireAdmin,
  requirePosAccess,
  requireStoreManagement
} from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import { checkoutRequestSchema } from "../validators/sale.validator.js";
import {
  salesAnalyticsQuerySchema,
  salesTrendsQuerySchema,
  topProductsQuerySchema,
  cashierSalesDetailsQuerySchema,
  cashierSalesParamsSchema,
  gstReportQuerySchema
} from "../validators/salesAnalytics.validator.js";
import {
  saleIdParamsSchema,
  salesQuerySchema
} from "../validators/sales.validator.js";

const router = Router();

router.use(verifyJWT, requirePosAccess);
router.get(
  "/",
  validateRequest(salesQuerySchema, "query"),
  salesController.getSalesHistory
);
router.get(
  "/analytics",
  requireStoreManagement,
  validateRequest(salesAnalyticsQuerySchema, "query"),
  salesController.getSalesAnalytics
);
router.get(
  "/analytics/trends",
  requireStoreManagement,
  validateRequest(salesTrendsQuerySchema, "query"),
  salesController.getSalesAnalyticsTrends
);
router.get(
  "/analytics/top-products",
  requireStoreManagement,
  validateRequest(topProductsQuerySchema, "query"),
  salesController.getSalesAnalyticsTopProducts
);
router.get(
  "/analytics/categories",
  requireStoreManagement,
  validateRequest(salesAnalyticsQuerySchema, "query"),
  salesController.getSalesAnalyticsCategories
);
router.get(
  "/analytics/report",
  requireStoreManagement,
  validateRequest(topProductsQuerySchema, "query"),
  salesController.getSalesReportData
);
router.get(
  "/analytics/gst-report/pdf",
  requireStoreManagement,
  validateRequest(gstReportQuerySchema, "query"),
  salesController.downloadGstReportPdf
);
router.get(
  "/analytics/gst-report",
  requireStoreManagement,
  validateRequest(gstReportQuerySchema, "query"),
  salesController.getGstReportData
);
router.get(
  "/analytics/cashiers",
  requireAdmin,
  validateRequest(salesAnalyticsQuerySchema, "query"),
  salesController.getCashierSalesReportData
);
router.get(
  "/analytics/cashiers/:cashierId",
  requireAdmin,
  validateRequest(cashierSalesParamsSchema, "params"),
  validateRequest(cashierSalesDetailsQuerySchema, "query"),
  salesController.getCashierSalesDetailsData
);
router.get(
  "/:saleId/invoice",
  validateRequest(saleIdParamsSchema, "params"),
  salesController.downloadSaleInvoice
);
router.get(
  "/:saleId",
  validateRequest(saleIdParamsSchema, "params"),
  salesController.getSaleDetails
);
router.post(
  "/checkout",
  validateRequest(checkoutRequestSchema),
  salesController.checkout
);

export default router;
