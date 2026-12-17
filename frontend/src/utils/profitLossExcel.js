import ExcelJS from "exceljs";

const CURRENCY_FORMAT = '"INR" #,##0.00;[Red]-"INR" #,##0.00';
const HEADER_FILL = "FF17365D";
const SECTION_FILL = "FFDCE6F1";

const formatDate = (value) => value || "All dates";

const styleHeader = (worksheet, rowNumber, lastColumn) => {
  const row = worksheet.getRow(rowNumber);
  row.height = 24;
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = row.getCell(column);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL }
    };
  }
};

const styleSection = (worksheet, rowNumber, lastColumn) => {
  worksheet.mergeCells(rowNumber, 1, rowNumber, lastColumn);
  const cell = worksheet.getCell(rowNumber, 1);
  cell.font = { bold: true, color: { argb: "FF1E3A8A" } };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: SECTION_FILL }
  };
};

const addCurrency = (cell, value) => {
  cell.value = value == null ? "Unavailable" : Number(value);
  if (typeof cell.value === "number") cell.numFmt = CURRENCY_FORMAT;
};

export const createProfitLossWorkbook = (report) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SmartMart";
  workbook.subject = "Profit and Loss Report";
  workbook.title = "SmartMart Profit & Loss Report";

  const summarySheet = workbook.addWorksheet("Profit & Loss", {
    views: [{ state: "frozen", ySplit: 4 }]
  });
  summarySheet.columns = [
    { header: "Metric", key: "metric", width: 34 },
    { header: "Amount (INR)", key: "amount", width: 24 }
  ];
  summarySheet.mergeCells("A1:B1");
  summarySheet.getCell("A1").value = "SmartMart | Profit & Loss Report";
  summarySheet.getCell("A1").font = {
    bold: true,
    size: 16,
    color: { argb: "FFFFFFFF" }
  };
  summarySheet.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: HEADER_FILL }
  };
  summarySheet.getCell("A2").value = "Reporting period";
  summarySheet.getCell("B2").value =
    `${formatDate(report.period.dateFrom)} to ${formatDate(report.period.dateTo)}`;
  summarySheet.getCell("A3").value = "COGS coverage";
  summarySheet.getCell("B3").value = report.summary.costCoverage.complete
    ? "Complete"
    : `Incomplete (${report.summary.costCoverage.unknownLines} lines missing cost)`;
  summarySheet.addRow([]);
  summarySheet.addRow(["Metric", "Amount (INR)"]);
  styleHeader(summarySheet, 5, 2);

  const summaryRows = [
    ["Total Revenue", report.summary.totalRevenue],
    ["Sales Returns", report.summary.salesReturns],
    ["Total Discounts", report.summary.totalDiscounts],
    ["Net Revenue", report.summary.netRevenue],
    ["Cost of Goods Sold", report.summary.costOfGoodsSold],
    ["Gross Profit", report.summary.grossProfit],
    ["Operating Expenses", report.summary.operatingExpenses],
    ["Net Profit / Loss", report.summary.netProfit]
  ];
  for (const [label, value] of summaryRows) {
    const row = summarySheet.addRow([label, null]);
    addCurrency(row.getCell(2), value);
  }

  const categoryTitleRow = summarySheet.rowCount + 2;
  styleSection(summarySheet, categoryTitleRow, 2);
  summarySheet.getCell(categoryTitleRow, 1).value = "Expense Category Breakdown";
  const categoryHeader = summarySheet.addRow(["Category", "Amount (INR)"]);
  styleHeader(summarySheet, categoryHeader.number, 2);
  if (report.expensesByCategory.length === 0) {
    summarySheet.addRow(["No operating expenses recorded", 0]);
  } else {
    for (const expense of report.expensesByCategory) {
      const row = summarySheet.addRow([expense.category, null]);
      addCurrency(row.getCell(2), expense.value);
    }
  }

  const monthlySheet = workbook.addWorksheet("Monthly Trend", {
    views: [{ state: "frozen", ySplit: 1 }]
  });
  monthlySheet.columns = [
    { header: "Month", key: "month", width: 18 },
    { header: "Revenue (INR)", key: "revenue", width: 20 },
    { header: "COGS (INR)", key: "cogs", width: 20 },
    { header: "Operating Expenses (INR)", key: "operatingExpenses", width: 28 },
    { header: "Net Profit / Loss (INR)", key: "netProfit", width: 26 }
  ];
  styleHeader(monthlySheet, 1, 5);
  for (const month of report.monthly) {
    const row = monthlySheet.addRow([
      month.month,
      month.revenue,
      month.cogs,
      month.operatingExpenses,
      month.netProfit
    ]);
    for (const column of [2, 3, 4, 5]) {
      addCurrency(row.getCell(column), row.getCell(column).value);
    }
  }
  return workbook;
};
