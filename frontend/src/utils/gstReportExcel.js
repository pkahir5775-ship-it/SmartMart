import ExcelJS from "exceljs";

const CURRENCY_FORMAT = '"INR" #,##0.00;[Red]-"INR" #,##0.00';
const DATE_FORMAT = "dd-mm-yyyy hh:mm";
const HEADER_FILL = "FF1E3A8A";
const SECTION_FILL = "FFE0E7FF";
const BORDER_COLOR = "FFCBD5E1";

const numeric = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formattedDate = (date) => {
  const value = String(date || "");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
};

const getDateRangeLabel = ({ dateFrom = "", dateTo = "" }) => {
  if (!dateFrom && !dateTo) return "All dates";
  return `From ${formattedDate(dateFrom) || "Beginning"} To ${
    formattedDate(dateTo) || "Present"
  }`;
};

const formatGeneratedAt = (value) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));

const styleTitle = (worksheet, range) => {
  worksheet.mergeCells(range);
  const cell = worksheet.getCell(range.split(":")[0]);
  cell.font = { name: "Aptos Display", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
  cell.alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(cell.row).height = 30;
};

const styleSection = (worksheet, rowNumber, lastColumn, label) => {
  const row = worksheet.getRow(rowNumber);
  row.getCell(1).value = label;
  worksheet.mergeCells(rowNumber, 1, rowNumber, lastColumn);
  row.height = 22;
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = row.getCell(column);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SECTION_FILL } };
    cell.font = { bold: true, color: { argb: "FF1E293B" } };
    cell.alignment = { vertical: "middle" };
  }
};

const styleHeader = (row) => {
  row.height = 26;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      bottom: { style: "thin", color: { argb: BORDER_COLOR } }
    };
  });
};

const addCurrencyFormat = (worksheet, row, columns) => {
  for (const column of columns) {
    const cell = worksheet.getRow(row).getCell(column);
    cell.numFmt = CURRENCY_FORMAT;
    cell.alignment = { horizontal: "right", vertical: "middle" };
  }
};

const taxRates = (transaction) =>
  [
    ...new Set(
      (transaction.taxBreakdown || [])
        .map((entry) => entry.taxRate)
        .filter((rate) => rate != null)
    )
  ]
    .map((rate) => `${rate}%`)
    .join(", ");

const customerTotals = (transactions) => {
  const grouped = new Map();
  for (const transaction of transactions) {
    const customer = String(transaction.customerName || "").trim() || "Not recorded";
    if (!grouped.has(customer)) {
      grouped.set(customer, {
        customer,
        salesAmount: 0,
        returnAmount: 0,
        taxableAmount: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        gstAmount: 0,
        finalAmount: 0
      });
    }

    const totals = grouped.get(customer);
    const isReturn = transaction.transactionType === "return";
    const sign = isReturn ? -1 : 1;
    if (isReturn) {
      totals.returnAmount += numeric(transaction.finalAmount);
    } else {
      totals.salesAmount += numeric(transaction.finalAmount);
    }
    totals.taxableAmount += sign * numeric(transaction.taxableAmount);
    totals.cgstAmount += sign * numeric(transaction.cgstAmount);
    totals.sgstAmount += sign * numeric(transaction.sgstAmount);
    totals.igstAmount += sign * numeric(transaction.igstAmount);
    totals.gstAmount += sign * numeric(transaction.taxTotal);
    totals.finalAmount += sign * numeric(transaction.finalAmount);
  }
  return [...grouped.values()].sort((left, right) =>
    left.customer.localeCompare(right.customer)
  );
};

const addMetadata = (worksheet, { dateFrom, dateTo, gstRate, generatedAt }, lastColumn) => {
  const dateRange = getDateRangeLabel({ dateFrom, dateTo });
  const values = [
    ["Report period", dateRange],
    ["Generated", formatGeneratedAt(generatedAt)],
    ["GST rate filter", gstRate === "" || gstRate == null ? "All rates" : `${gstRate}%`]
  ];
  values.forEach(([label, value], index) => {
    const rowNumber = index + 2;
    worksheet.getCell(rowNumber, 1).value = label;
    worksheet.getCell(rowNumber, 1).font = { bold: true, color: { argb: "FF475569" } };
    worksheet.getCell(rowNumber, 2).value = value;
    worksheet.mergeCells(rowNumber, 2, rowNumber, lastColumn);
  });
};

export const createGstReportWorkbook = async (
  report,
  {
    dateFrom = "",
    dateTo = "",
    gstRate = "",
    generatedAt = new Date()
  } = {}
) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SmartMart";
  workbook.subject = "Detailed GST report";
  workbook.title = "SmartMart Detailed GST Report";
  workbook.created = new Date(generatedAt);
  workbook.modified = new Date(generatedAt);

  const summary = report.summary || {};
  const transactions = report.transactions || [];
  const rates = report.rateSummary || [];
  const pagination = report.pagination || {};

  const summarySheet = workbook.addWorksheet("Summary", {
    views: [{ state: "frozen", ySplit: 7 }]
  });
  summarySheet.columns = [
    { width: 36 },
    { width: 22 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 20 }
  ];
  styleTitle(summarySheet, "A1:F1");
  summarySheet.getCell("A1").value = "SmartMart | Detailed GST Report";
  addMetadata(summarySheet, { dateFrom, dateTo, gstRate, generatedAt }, 6);
  summarySheet.getCell("A5").value = "Transaction page";
  summarySheet.getCell("A5").font = { bold: true, color: { argb: "FF475569" } };
  summarySheet.getCell("B5").value =
    `${pagination.page || 1} of ${pagination.totalPages || 1} · ${
      pagination.total ?? transactions.length
    } matching transactions`;
  summarySheet.mergeCells("B5:F5");

  styleSection(summarySheet, 7, 2, "GST Summary");
  summarySheet.getRow(8).values = ["Metric", "Amount"];
  styleHeader(summarySheet.getRow(8));
  const summaryRows = [
    ["Total Sales", summary.totalSalesAmount],
    ["Total Taxable Amount", summary.totalTaxableAmount],
    ["Net Taxable Amount", summary.netTaxableAmount],
    ["Total CGST", summary.totalCgst],
    ["Total SGST", summary.totalSgst],
    ["Total IGST", summary.totalIgst],
    ["Total GST Collected", summary.totalGst],
    ["Recorded Returns", summary.totalReturnsAmount],
    ["Returned Taxable Amount", summary.totalReturnsTaxableAmount]
  ];
  summaryRows.forEach(([label, value], index) => {
    const rowNumber = 9 + index;
    summarySheet.getCell(rowNumber, 1).value = label;
    summarySheet.getCell(rowNumber, 2).value = numeric(value);
    addCurrencyFormat(summarySheet, rowNumber, [2]);
    summarySheet.getRow(rowNumber).border = {
      bottom: { style: "hair", color: { argb: BORDER_COLOR } }
    };
  });

  const rateSectionRow = 20;
  styleSection(summarySheet, rateSectionRow, 6, "GST Rate-wise Breakdown");
  const rateHeaderRow = rateSectionRow + 1;
  summarySheet.getRow(rateHeaderRow).values = [
    "GST Rate",
    "Net Taxable",
    "CGST",
    "SGST",
    "IGST",
    "Net GST"
  ];
  styleHeader(summarySheet.getRow(rateHeaderRow));
  rates.forEach((rate, index) => {
    const rowNumber = rateHeaderRow + 1 + index;
    summarySheet.getRow(rowNumber).values = [
      `${rate.gstRate}%`,
      numeric(rate.taxableAmount),
      numeric(rate.cgstAmount),
      numeric(rate.sgstAmount),
      numeric(rate.igstAmount),
      numeric(rate.gstAmount)
    ];
    addCurrencyFormat(summarySheet, rowNumber, [2, 3, 4, 5, 6]);
    summarySheet.getRow(rowNumber).border = {
      bottom: { style: "hair", color: { argb: BORDER_COLOR } }
    };
  });
  summarySheet.autoFilter = {
    from: `A${rateHeaderRow}`,
    to: `F${Math.max(rateHeaderRow, rateHeaderRow + rates.length)}`
  };

  const customerSheet = workbook.addWorksheet("Customer Summary", {
    views: [{ state: "frozen", ySplit: 6 }]
  });
  customerSheet.columns = [
    { width: 30 },
    { width: 18 },
    { width: 18 },
    { width: 19 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 20 }
  ];
  styleTitle(customerSheet, "A1:I1");
  customerSheet.getCell("A1").value = "Customer-wise GST Summary";
  addMetadata(customerSheet, { dateFrom, dateTo, gstRate, generatedAt }, 9);
  customerSheet.getCell("A5").value = "Transactions included";
  customerSheet.getCell("A5").font = { bold: true, color: { argb: "FF475569" } };
  customerSheet.getCell("B5").value =
    `${transactions.length} rows on page ${pagination.page || 1} of ${
      pagination.totalPages || 1
    }`;
  customerSheet.mergeCells("B5:I5");
  styleSection(customerSheet, 6, 9, "Customer Totals from Displayed Transactions");
  customerSheet.getRow(7).values = [
    "Customer",
    "Sales Amount",
    "Return Amount",
    "Net Taxable",
    "Net CGST",
    "Net SGST",
    "Net IGST",
    "Net GST",
    "Net Final / Refund"
  ];
  styleHeader(customerSheet.getRow(7));
  const customers = customerTotals(transactions);
  customers.forEach((customer, index) => {
    const rowNumber = 8 + index;
    customerSheet.getRow(rowNumber).values = [
      customer.customer,
      customer.salesAmount,
      customer.returnAmount,
      customer.taxableAmount,
      customer.cgstAmount,
      customer.sgstAmount,
      customer.igstAmount,
      customer.gstAmount,
      customer.finalAmount
    ];
    addCurrencyFormat(customerSheet, rowNumber, [2, 3, 4, 5, 6, 7, 8, 9]);
    customerSheet.getRow(rowNumber).border = {
      bottom: { style: "hair", color: { argb: BORDER_COLOR } }
    };
  });
  customerSheet.autoFilter = {
    from: "A7",
    to: `I${Math.max(7, 7 + customers.length)}`
  };

  const transactionSheet = workbook.addWorksheet("Transaction Details", {
    views: [{ state: "frozen", ySplit: 6, activeCell: "A7" }]
  });
  transactionSheet.columns = [
    { width: 13 },
    { width: 25 },
    { width: 25 },
    { width: 20 },
    { width: 28 },
    { width: 14 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 21 }
  ];
  styleTitle(transactionSheet, "A1:L1");
  transactionSheet.getCell("A1").value = "SmartMart | GST Transaction Details";
  addMetadata(transactionSheet, { dateFrom, dateTo, gstRate, generatedAt }, 12);
  transactionSheet.getCell("A5").value = "Transactions included";
  transactionSheet.getCell("A5").font = { bold: true, color: { argb: "FF475569" } };
  transactionSheet.getCell("B5").value =
    `${transactions.length} rows on page ${pagination.page || 1} of ${
      pagination.totalPages || 1
    } (${pagination.total ?? transactions.length} matching transactions)`;
  transactionSheet.mergeCells("B5:L5");
  const transactionHeaderRow = 6;
  transactionSheet.getRow(transactionHeaderRow).values = [
    "Type",
    "Invoice / Return Ref",
    "Original Sale Ref",
    "Date & Time",
    "Customer",
    "GST Rate(s)",
    "Taxable Amount",
    "CGST",
    "SGST",
    "IGST",
    "Total GST",
    "Final / Refund Amount"
  ];
  styleHeader(transactionSheet.getRow(transactionHeaderRow));
  transactions.forEach((transaction, index) => {
    const rowNumber = transactionHeaderRow + 1 + index;
    const date = transaction.transactionDate
      ? new Date(transaction.transactionDate)
      : null;
    const row = transactionSheet.getRow(rowNumber);
    row.values = [
      transaction.transactionType === "return" ? "Return" : "Sale",
      transaction.reference || "",
      transaction.saleReference || "",
      date && !Number.isNaN(date.getTime()) ? date : "",
      transaction.customerName || "Not recorded",
      taxRates(transaction),
      numeric(transaction.taxableAmount),
      numeric(transaction.cgstAmount),
      numeric(transaction.sgstAmount),
      numeric(transaction.igstAmount),
      numeric(transaction.taxTotal),
      numeric(transaction.finalAmount)
    ];
    row.getCell(4).numFmt = DATE_FORMAT;
    row.getCell(4).alignment = { horizontal: "center", vertical: "middle" };
    addCurrencyFormat(transactionSheet, rowNumber, [7, 8, 9, 10, 11, 12]);
    row.getCell(1).font = {
      bold: true,
      color: {
        argb: transaction.transactionType === "return" ? "FF92400E" : "FF166534"
      }
    };
    row.eachCell((cell) => {
      cell.border = { bottom: { style: "hair", color: { argb: BORDER_COLOR } } };
      if (cell.alignment?.vertical !== "middle") {
        cell.alignment = { ...cell.alignment, vertical: "middle" };
      }
    });
  });
  transactionSheet.autoFilter = {
    from: `A${transactionHeaderRow}`,
    to: `L${Math.max(transactionHeaderRow, transactionHeaderRow + transactions.length)}`
  };

  return workbook.xlsx.writeBuffer();
};
