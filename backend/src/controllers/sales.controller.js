import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  checkoutSale,
  getSaleById,
  getSales
} from "../services/sales.service.js";
import {
  getCategorySales,
  getCashierSalesDetails,
  getCashierSalesReport,
  getGstReport,
  getSalesAnalyticsSummary,
  getSalesReport,
  getSalesTrendsAndSummary,
  getTopSellingProducts
} from "../services/salesAnalytics.service.js";
import { generateSaleInvoicePdf } from "../services/salesInvoice.service.js";
import { generateGstReportPdf } from "../services/gstReportPdf.service.js";
import { ApiError } from "../utils/ApiError.js";
import { SALE_STATUS } from "../constants/sales.js";

export const getSalesAnalytics = asyncHandler(async (req, res) => {
  const summary = await getSalesAnalyticsSummary(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, { summary }, "Sales analytics retrieved"));
});

export const getSalesAnalyticsTrends = asyncHandler(async (req, res) => {
  const { trends, summary } = await getSalesTrendsAndSummary(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, { trends, summary }, "Sales trends retrieved"));
});

export const getSalesAnalyticsTopProducts = asyncHandler(async (req, res) => {
  const products = await getTopSellingProducts(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, { products }, "Top selling products retrieved"));
});

export const getSalesAnalyticsCategories = asyncHandler(async (req, res) => {
  const categories = await getCategorySales(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, { categories }, "Category sales retrieved"));
});

export const getSalesReportData = asyncHandler(async (req, res) => {
  const report = await getSalesReport(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, report, "Sales report retrieved"));
});

export const getGstReportData = asyncHandler(async (req, res) => {
  const report = await getGstReport(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, report, "Detailed GST report retrieved"));
});

export const downloadGstReportPdf = asyncHandler(async (req, res) => {
  const report = await getGstReport(req.query);
  const pdf = await generateGstReportPdf(report, req.query);
  const period = [req.query.dateFrom, req.query.dateTo]
    .filter(Boolean)
    .join("-to-") || "all-dates";
  const rateSuffix =
    req.query.gstRate === "" ? "" : `-rate-${req.query.gstRate}`;
  res
    .status(200)
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="SmartMart-GST-Report-${period}${rateSuffix}-page-${req.query.page}.pdf"`,
      "Content-Length": pdf.length,
      "Cache-Control": "private, no-store"
    })
    .send(pdf);
});

export const getCashierSalesReportData = asyncHandler(async (req, res) => {
  const cashiers = await getCashierSalesReport(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, { cashiers }, "Cashier sales report retrieved"));
});

export const getCashierSalesDetailsData = asyncHandler(async (req, res) => {
  const result = await getCashierSalesDetails({
    ...req.query,
    cashierId: req.params.cashierId
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Cashier sales details retrieved"));
});

export const getSalesHistory = asyncHandler(async (req, res) => {
  const result = await getSales(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Sales history retrieved"));
});

export const getSaleDetails = asyncHandler(async (req, res) => {
  const sale = await getSaleById(req.params.saleId);
  res
    .status(200)
    .json(new ApiResponse(200, { sale }, "Sale details retrieved"));
});

export const downloadSaleInvoice = asyncHandler(async (req, res) => {
  const sale = await getSaleById(req.params.saleId);
  if (sale.status !== SALE_STATUS.COMPLETED) {
    throw new ApiError(409, "Invoices are available only for completed sales.");
  }
  const invoice = await generateSaleInvoicePdf(sale);
  const safeSaleNumber = sale.saleNumber.replace(/[^A-Za-z0-9._-]/g, "_");
  res
    .status(200)
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Invoice-${safeSaleNumber}.pdf"`,
      "Content-Length": invoice.length,
      "Cache-Control": "private, no-store"
    })
    .send(invoice);
});

export const checkout = asyncHandler(async (req, res) => {
  const result = await checkoutSale({
    ...req.body,
    soldBy: req.user._id,
    auditActor: req.user,
    role: req.user.role,
    idempotencyKey: req.get("Idempotency-Key"),
    paymentMethod: req.body.paymentMethod || ""
  });
  const statusCode = result.idempotentReplay ? 200 : 201;
  res
    .status(statusCode)
    .json(
      new ApiResponse(
        statusCode,
        { sale: result.sale },
        result.idempotentReplay ? "Existing checkout returned" : "Sale checked out successfully"
      )
    );
});
