import ExcelJS from "exceljs";

const CURRENCY_FORMAT = '"INR" #,##0.00;[Red]("INR" #,##0.00);-';
const DATE_TIME_FORMAT = "dd mmm yyyy, hh:mm";
const COLORS = {
  navy: "FF17365D",
  navyDark: "FF102A43",
  section: "FFEAF0F7",
  border: "FFD5DEE8",
  alternate: "FFF6F8FB",
  text: "FF243447",
  muted: "FF64748B",
  green: "FF166534",
  greenFill: "FFE8F5EE",
  red: "FFB42318",
  redFill: "FFFDECEC",
  amber: "FF92400E",
  amberFill: "FFFFF5D6",
  white: "FFFFFFFF"
};
const HEADER_ROW = 7;

const formatDate = (value) => {
  if (!value) return "All dates";
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return "Not specified";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(date);
};

const formatPeriod = (period = {}) => {
  const { dateFrom = "", dateTo = "" } = period;
  if (!dateFrom && !dateTo) return "All dates";
  if (dateFrom && dateTo) {
    return `${formatDate(dateFrom)} to ${formatDate(dateTo)}`;
  }
  return dateFrom
    ? `From ${formatDate(dateFrom)}`
    : `Through ${formatDate(dateTo)}`;
};

const parseGeneratedAt = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const styleTitle = (worksheet, lastColumn, title) => {
  worksheet.mergeCells(1, 1, 1, lastColumn);
  const cell = worksheet.getCell(1, 1);
  cell.value = title;
  cell.font = {
    name: "Aptos Display",
    size: 18,
    bold: true,
    color: { argb: COLORS.white }
  };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: COLORS.navy }
  };
  cell.alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(1).height = 34;
};

const addReportMetadata = (worksheet, report, generatedAt, lastColumn) => {
  const metadata = [
    ["Reporting period", formatPeriod(report.period)],
    ["Generated", generatedAt],
    [
      "Historical cost coverage",
      report.summary.costCoverage.complete
        ? `Complete (${report.summary.costCoverage.knownLines} costed lines)`
        : `Incomplete (${report.summary.costCoverage.unknownLines} lines missing reliable cost)`
    ]
  ];

  metadata.forEach(([label, value], index) => {
    const rowNumber = index + 2;
    const labelCell = worksheet.getCell(rowNumber, 1);
    labelCell.value = label;
    labelCell.font = { bold: true, color: { argb: COLORS.muted } };
    const valueCell = worksheet.getCell(rowNumber, 2);
    valueCell.value = value;
    valueCell.alignment = { vertical: "middle", wrapText: true };
    if (rowNumber === 3 && value instanceof Date) {
      valueCell.numFmt = DATE_TIME_FORMAT;
    }
    if (rowNumber === 4 && !report.summary.costCoverage.complete) {
      valueCell.font = { bold: true, color: { argb: COLORS.amber } };
      valueCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: COLORS.amberFill }
      };
    }
    if (lastColumn > 2) {
      worksheet.mergeCells(rowNumber, 2, rowNumber, lastColumn);
    }
    worksheet.getRow(rowNumber).height = rowNumber === 4 ? 28 : 21;
  });
};

const styleSection = (worksheet, rowNumber, lastColumn, title) => {
  worksheet.mergeCells(rowNumber, 1, rowNumber, lastColumn);
  const row = worksheet.getRow(rowNumber);
  row.getCell(1).value = title;
  row.height = 23;
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = row.getCell(column);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLORS.section }
    };
    cell.font = { bold: true, color: { argb: COLORS.navyDark } };
    cell.alignment = { vertical: "middle" };
  }
};

const styleHeader = (worksheet, rowNumber, lastColumn) => {
  const row = worksheet.getRow(rowNumber);
  row.height = 30;
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = row.getCell(column);
    cell.font = { bold: true, color: { argb: COLORS.white } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLORS.navyDark }
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: column === 1 ? "left" : "center",
      wrapText: true
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: COLORS.border } }
    };
  }
};

const styleBodyRows = (worksheet, firstRow, lastRow, lastColumn) => {
  for (let rowNumber = firstRow; rowNumber <= lastRow; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    row.height = 22;
    for (let column = 1; column <= lastColumn; column += 1) {
      const cell = row.getCell(column);
      cell.font = { name: "Aptos", size: 10, color: { argb: COLORS.text } };
      cell.alignment = { vertical: "middle", wrapText: column === 1 };
      cell.border = {
        bottom: { style: "hair", color: { argb: COLORS.border } }
      };
      if ((rowNumber - firstRow) % 2 === 1) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: COLORS.alternate }
        };
      }
    }
  }
};

const setCurrency = (cell, value) => {
  const parsed = Number(value);
  if (value == null || !Number.isFinite(parsed)) {
    cell.value = "Unavailable";
    cell.font = { ...cell.font, italic: true, color: { argb: COLORS.amber } };
    return;
  }
  cell.value = parsed;
  cell.numFmt = CURRENCY_FORMAT;
  cell.alignment = { ...cell.alignment, horizontal: "right", vertical: "middle" };
};

const setProfitStyle = (cell, value) => {
  if (value == null || !Number.isFinite(Number(value))) {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLORS.amberFill }
    };
    cell.font = { ...cell.font, bold: true, color: { argb: COLORS.amber } };
    return;
  }
  const isLoss = Number(value) < 0;
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: isLoss ? COLORS.redFill : COLORS.greenFill }
  };
  cell.font = {
    ...cell.font,
    bold: true,
    color: { argb: isLoss ? COLORS.red : COLORS.green }
  };
};

const addProfitConditionalFormatting = (worksheet, cellAddress) => {
  worksheet.addConditionalFormatting({
    ref: cellAddress,
    rules: [
      {
        type: "cellIs",
        operator: "lessThan",
        formulae: ["0"],
        style: {
          font: { bold: true, color: { argb: COLORS.red } },
          fill: {
            type: "pattern",
            pattern: "solid",
            bgColor: { argb: COLORS.redFill }
          }
        }
      },
      {
        type: "cellIs",
        operator: "greaterThanOrEqual",
        formulae: ["0"],
        style: {
          font: { bold: true, color: { argb: COLORS.green } },
          fill: {
            type: "pattern",
            pattern: "solid",
            bgColor: { argb: COLORS.greenFill }
          }
        }
      }
    ]
  });
};

const setupSheet = (worksheet, headerRow, lastColumn, tableLastRow) => {
  worksheet.views = [{ state: "frozen", ySplit: headerRow }];
  const lastColumnLetter = worksheet.getColumn(lastColumn).letter;
  worksheet.autoFilter = `A${headerRow}:${lastColumnLetter}${Math.max(
    headerRow,
    tableLastRow
  )}`;
  worksheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: worksheet.PAPER_SIZE_A4,
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }
  };
  worksheet.properties.pageSetUpPr = {
    fitToPage: true,
    autoPageBreaks: false
  };
  worksheet.headerFooter.oddFooter =
    "&LSmartMart | Profit & Loss Report&RPage &P of &N";
  worksheet.printTitlesRow = `${headerRow}:${headerRow}`;
  worksheet.printArea = `A1:${lastColumnLetter}${worksheet.rowCount}`;
};

const styleTotalRow = (worksheet, rowNumber, lastColumn) => {
  const row = worksheet.getRow(rowNumber);
  row.height = 25;
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = row.getCell(column);
    cell.font = { bold: true, color: { argb: COLORS.navyDark } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLORS.section }
    };
    cell.border = {
      top: { style: "thin", color: { argb: COLORS.navy } },
      bottom: { style: "double", color: { argb: COLORS.navy } }
    };
  }
};

const formatMonth = (value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? String(value || "Not recorded") : date;
};

const applyCommonHeader = (worksheet, report, generatedAt, lastColumn, title) => {
  styleTitle(worksheet, lastColumn, title);
  addReportMetadata(worksheet, report, generatedAt, lastColumn);
};

export const createProfitLossWorkbook = (report, { generatedAt = new Date() } = {}) => {
  if (!report?.period || !report?.summary?.costCoverage) {
    throw new TypeError("A complete profit and loss report is required.");
  }

  const generated = parseGeneratedAt(generatedAt);
  if (!generated) {
    throw new TypeError("A valid report generation date is required.");
  }

  const summary = report.summary;
  const monthly = Array.isArray(report.monthly) ? report.monthly : [];
  const expensesByCategory = Array.isArray(report.expensesByCategory)
    ? report.expensesByCategory
    : [];
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SmartMart";
  workbook.subject = "Profit and Loss Report";
  workbook.title = "SmartMart Profit & Loss Report";
  workbook.created = generated;
  workbook.modified = generated;

  const summarySheet = workbook.addWorksheet("Profit & Loss Summary");
  summarySheet.columns = [
    { width: 32 },
    { width: 24 },
    { width: 62 }
  ];
  applyCommonHeader(
    summarySheet,
    report,
    generated,
    3,
    "SMARTMART | PROFIT & LOSS REPORT"
  );
  styleSection(summarySheet, 6, 3, "Financial Summary");
  summarySheet.getRow(HEADER_ROW).values = [
    "Metric",
    "Amount (INR)",
    "Notes"
  ];
  styleHeader(summarySheet, HEADER_ROW, 3);

  const summaryRows = [
    ["Total Revenue", summary.totalRevenue, "Recorded sales revenue for the selected period."],
    ["Sales Returns", summary.salesReturns, "Accepted sales returns in the selected period."],
    ["Total Discounts", summary.totalDiscounts, "Recorded discounts applied to sales."],
    ["Net Revenue", summary.netRevenue, "Reported net revenue after returns and discounts."],
    ["Cost of Goods Sold (COGS)", summary.costOfGoodsSold, "Unavailable when historical cost coverage is incomplete."],
    ["Gross Profit", summary.grossProfit, "Reported gross profit from the P&L report."],
    ["Operating Expenses", summary.operatingExpenses, "Recorded operating expenses only."],
    ["Net Profit / Loss", summary.netProfit, "Reported net profit or loss from the P&L report."]
  ];
  summaryRows.forEach(([label, value, note], index) => {
    const rowNumber = HEADER_ROW + 1 + index;
    const row = summarySheet.getRow(rowNumber);
    row.values = [label, null, note];
    setCurrency(row.getCell(2), value);
  });
  styleBodyRows(summarySheet, HEADER_ROW + 1, summarySheet.rowCount, 3);
  summaryRows.forEach(([label, value], index) => {
    if (label === "Gross Profit" || label === "Net Profit / Loss") {
      const rowNumber = HEADER_ROW + 1 + index;
      setProfitStyle(summarySheet.getCell(rowNumber, 2), value);
      summarySheet.getCell(rowNumber, 1).font = {
        bold: true,
        color: { argb: COLORS.navyDark }
      };
      addProfitConditionalFormatting(summarySheet, `B${rowNumber}`);
    }
  });
  setupSheet(summarySheet, HEADER_ROW, 3, summarySheet.rowCount);

  const revenueSheet = workbook.addWorksheet("Revenue & Sales");
  revenueSheet.columns = [
    { width: 32 },
    { width: 24 },
    { width: 64 }
  ];
  applyCommonHeader(
    revenueSheet,
    report,
    generated,
    3,
    "SMARTMART | REVENUE & SALES"
  );
  styleSection(revenueSheet, 6, 3, "Selected-period Revenue Summary");
  revenueSheet.getRow(HEADER_ROW).values = ["Metric", "Amount (INR)", "Notes"];
  styleHeader(revenueSheet, HEADER_ROW, 3);
  const revenueRows = [
    ["Total Revenue", summary.totalRevenue, "As reported for the selected period."],
    ["Sales Returns", summary.salesReturns, "Accepted returns as reported."],
    ["Total Discounts", summary.totalDiscounts, "Recorded sales discounts."],
    ["Net Revenue", summary.netRevenue, "Net revenue value from the report."]
  ];
  revenueRows.forEach(([label, value, note], index) => {
    const row = revenueSheet.getRow(HEADER_ROW + 1 + index);
    row.values = [label, null, note];
    setCurrency(row.getCell(2), value);
  });
  styleBodyRows(revenueSheet, HEADER_ROW + 1, revenueSheet.rowCount, 3);
  setupSheet(revenueSheet, HEADER_ROW, 3, revenueSheet.rowCount);
  const revenueTrendStart = revenueSheet.rowCount + 2;
  styleSection(revenueSheet, revenueTrendStart, 3, "Monthly Net Revenue");
  const revenueTrendHeader = revenueTrendStart + 1;
  revenueSheet.getRow(revenueTrendHeader).values = [
    "Month",
    "Net Revenue (INR)",
    "Cost Coverage"
  ];
  styleHeader(revenueSheet, revenueTrendHeader, 3);
  const revenueTrendRows = monthly.length
    ? monthly.map((month) => [
        formatMonth(month.month),
        month.revenue,
        month.costComplete ? "Complete" : "Incomplete"
      ])
    : [["No monthly activity", null, "No data for this period."]];
  revenueTrendRows.forEach((values, index) => {
    const rowNumber = revenueTrendHeader + 1 + index;
    const row = revenueSheet.getRow(rowNumber);
    row.values = values;
    if (values[0] instanceof Date) row.getCell(1).numFmt = "mmm yyyy";
    setCurrency(row.getCell(2), values[1]);
  });
  styleBodyRows(
    revenueSheet,
    revenueTrendHeader + 1,
    revenueSheet.rowCount,
    3
  );
  revenueSheet.autoFilter = `A${revenueTrendHeader}:C${revenueSheet.rowCount}`;
  revenueSheet.printTitlesRow = `${revenueTrendHeader}:${revenueTrendHeader}`;
  revenueSheet.printArea = `A1:C${revenueSheet.rowCount}`;

  const cogsSheet = workbook.addWorksheet("Cost of Goods Sold (COGS)");
  cogsSheet.columns = [
    { width: 24 },
    { width: 24 },
    { width: 60 }
  ];
  applyCommonHeader(
    cogsSheet,
    report,
    generated,
    3,
    "SMARTMART | COST OF GOODS SOLD"
  );
  styleSection(cogsSheet, 6, 3, "Reported COGS by Period");
  cogsSheet.getRow(HEADER_ROW).values = [
    "Period",
    "COGS (INR)",
    "Cost Coverage"
  ];
  styleHeader(cogsSheet, HEADER_ROW, 3);
  const cogsRows = [
    [
      "Selected period",
      summary.costOfGoodsSold,
      summary.costCoverage.complete
        ? `Complete; ${summary.costCoverage.knownLines} costed lines.`
        : `Incomplete; ${summary.costCoverage.unknownLines} sale or return line(s) lack reliable cost.`
    ],
    ...monthly.map((month) => [
      formatMonth(month.month),
      month.cogs,
      month.costComplete ? "Complete" : "Incomplete"
    ])
  ];
  if (monthly.length === 0) {
    cogsRows.push(["No monthly activity", null, "No data for this period."]);
  }
  cogsRows.forEach((values, index) => {
    const rowNumber = HEADER_ROW + 1 + index;
    const row = cogsSheet.getRow(rowNumber);
    row.values = values;
    if (values[0] instanceof Date) row.getCell(1).numFmt = "mmm yyyy";
    setCurrency(row.getCell(2), values[1]);
    if (index === 0) styleTotalRow(cogsSheet, rowNumber, 3);
  });
  styleBodyRows(cogsSheet, HEADER_ROW + 1, cogsSheet.rowCount, 3);
  styleTotalRow(cogsSheet, HEADER_ROW + 1, 3);
  setupSheet(cogsSheet, HEADER_ROW, 3, cogsSheet.rowCount);

  const expensesSheet = workbook.addWorksheet("Expenses");
  expensesSheet.columns = [{ width: 38 }, { width: 24 }, { width: 58 }];
  applyCommonHeader(
    expensesSheet,
    report,
    generated,
    3,
    "SMARTMART | OPERATING EXPENSES"
  );
  styleSection(expensesSheet, 6, 3, "Expense Category Breakdown");
  expensesSheet.getRow(HEADER_ROW).values = [
    "Category",
    "Amount (INR)",
    "Notes"
  ];
  styleHeader(expensesSheet, HEADER_ROW, 3);
  const expenseRows = expensesByCategory.length
    ? expensesByCategory.map((expense) => [
        expense.category,
        expense.value,
        "Recorded operating expenses for this category."
      ])
    : [["No operating expenses recorded", 0, "No expenses in the selected period."]];
  expenseRows.forEach(([category, value, note], index) => {
    const row = expensesSheet.getRow(HEADER_ROW + 1 + index);
    row.values = [category, null, note];
    setCurrency(row.getCell(2), value);
  });
  const expenseTotalRow = expensesSheet.rowCount + 1;
  expensesSheet.getRow(expenseTotalRow).values = [
    "Total Operating Expenses",
    null,
    "Matches the P&L summary total."
  ];
  setCurrency(expensesSheet.getCell(expenseTotalRow, 2), summary.operatingExpenses);
  styleBodyRows(
    expensesSheet,
    HEADER_ROW + 1,
    expenseTotalRow - 1,
    3
  );
  styleTotalRow(expensesSheet, expenseTotalRow, 3);
  setupSheet(expensesSheet, HEADER_ROW, 3, expenseTotalRow - 1);

  const analysisSheet = workbook.addWorksheet("Net Profit Analysis");
  analysisSheet.columns = [
    { width: 26 },
    { width: 32 },
    { width: 24 },
    { width: 20 }
  ];
  applyCommonHeader(
    analysisSheet,
    report,
    generated,
    4,
    "SMARTMART | NET PROFIT ANALYSIS"
  );
  styleSection(analysisSheet, 6, 4, "Reported P&L Values by Period");
  analysisSheet.getRow(HEADER_ROW).values = [
    "Period",
    "Metric",
    "Amount (INR)",
    "Cost Coverage"
  ];
  styleHeader(analysisSheet, HEADER_ROW, 4);
  const analysisRows = (report.breakdown || []).map((item) => [
    "Selected period",
    item.label,
    item.value,
    summary.costCoverage.complete ? "Complete" : "Incomplete"
  ]);
  for (const month of monthly) {
    analysisRows.push(
      ...[
        ["Net Revenue", month.revenue],
        ["COGS", month.cogs],
        ["Operating Expenses", month.operatingExpenses],
        ["Net Profit / Loss", month.netProfit]
      ].map(([label, value]) => [
        formatMonth(month.month),
        label,
        value,
        month.costComplete ? "Complete" : "Incomplete"
      ])
    );
  }
  if (analysisRows.length === 0) {
    analysisRows.push([
      "Selected period",
      "No monthly activity",
      null,
      summary.costCoverage.complete ? "Complete" : "Incomplete"
    ]);
  }
  analysisRows.forEach((values, index) => {
    const rowNumber = HEADER_ROW + 1 + index;
    const row = analysisSheet.getRow(rowNumber);
    row.values = values;
    if (values[0] instanceof Date) row.getCell(1).numFmt = "mmm yyyy";
    setCurrency(row.getCell(3), values[2]);
    if (
      values[1] === "Gross Profit" ||
      values[1] === "Net Profit / Loss"
    ) {
      setProfitStyle(row.getCell(3), values[2]);
      addProfitConditionalFormatting(analysisSheet, `C${rowNumber}`);
      row.getCell(2).font = { bold: true, color: { argb: COLORS.navyDark } };
    }
  });
  styleBodyRows(
    analysisSheet,
    HEADER_ROW + 1,
    analysisSheet.rowCount,
    4
  );
  analysisRows.forEach((values, index) => {
    if (
      values[1] === "Gross Profit" ||
      values[1] === "Net Profit / Loss"
    ) {
      setProfitStyle(
        analysisSheet.getCell(HEADER_ROW + 1 + index, 3),
        values[2]
      );
    }
  });
  setupSheet(
    analysisSheet,
    HEADER_ROW,
    4,
    Math.max(HEADER_ROW + 1, analysisSheet.rowCount)
  );

  return workbook;
};
