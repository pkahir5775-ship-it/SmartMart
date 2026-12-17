import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { getProfitLossReport } from "../services/profitLoss.service.js";
import { generateProfitLossPdf } from "../services/profitLossPdf.service.js";

export const getProfitLoss = asyncHandler(async (req, res) => {
  const report = await getProfitLossReport(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, report, "Profit and loss report retrieved"));
});

export const downloadProfitLossPdf = asyncHandler(async (req, res) => {
  const report = await getProfitLossReport(req.query);
  const pdf = await generateProfitLossPdf(report);
  const period = [req.query.dateFrom, req.query.dateTo]
    .filter(Boolean)
    .join("-to-") || "all-dates";
  res
    .status(200)
    .set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="SmartMart-Profit-Loss-${period}.pdf"`,
      "Content-Length": pdf.length,
      "Cache-Control": "private, no-store"
    })
    .send(pdf);
});
