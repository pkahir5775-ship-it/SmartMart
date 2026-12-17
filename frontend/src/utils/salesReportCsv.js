const escapeCell = (value) => {
  const text = String(value ?? "");
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
};

const csvRow = (values) => values.map(escapeCell).join(",");

export const createSalesReportCsv = (report, trends = []) => {
  const lines = [
    csvRow(["SmartMart Sales Report"]),
    csvRow(["Metric", "Value"]),
    ...Object.entries(report.summary || {}).map(([key, value]) =>
      csvRow([key, value])
    ),
    "",
    csvRow(["Sales Trend"]),
    csvRow(["Date", "Revenue", "Transactions", "Units Sold"]),
    ...(trends || []).map((entry) =>
      csvRow([
        entry.date ? new Date(entry.date).toISOString() : "",
        entry.revenue,
        entry.salesCount,
        entry.productsSold
      ])
    ),
    "",
    csvRow(["Top Selling Products"]),
    csvRow(["Rank", "Product", "SKU", "Units Sold", "Revenue"]),
    ...(report.topProducts || []).map((product, index) =>
      csvRow([
        index + 1,
        product.productName,
        product.sku,
        product.unitsSold,
        product.revenue
      ])
    ),
    "",
    csvRow(["Category Sales"]),
    csvRow(["Category", "Units Sold", "Revenue"]),
    ...(report.categories || []).map((category) =>
      csvRow([
        category.categoryName,
        category.productsSold,
        category.revenue
      ])
    )
  ];
  return `\uFEFF${lines.join("\r\n")}`;
};

export const createGstReportCsv = (
  report,
  { dateFrom = "", dateTo = "", gstRate = "" } = {}
) => {
  const summary = report.summary || {};
  const transactions = report.transactions || [];
  const rateSummary = report.rateSummary || [];
  const lines = [
    csvRow(["SmartMart Detailed GST Report"]),
    csvRow(["Date from", dateFrom || "All dates"]),
    csvRow(["Date to", dateTo || "All dates"]),
    csvRow(["GST rate filter", gstRate === "" ? "All rates" : `${gstRate}%`]),
    csvRow([
      "Page",
      report.pagination?.page || 1,
      "of",
      report.pagination?.totalPages || 1,
      "Transactions",
      report.pagination?.total || transactions.length
    ]),
    "",
    csvRow(["Summary", "Amount"]),
    csvRow(["Total Sales", summary.totalSalesAmount]),
    csvRow(["Total Taxable Amount", summary.totalTaxableAmount]),
    csvRow(["Net Taxable Amount", summary.netTaxableAmount]),
    csvRow(["Total CGST", summary.totalCgst]),
    csvRow(["Total SGST", summary.totalSgst]),
    csvRow(["Total IGST", summary.totalIgst]),
    csvRow(["Total GST Collected", summary.totalGst]),
    csvRow(["Recorded Returns", summary.totalReturnsAmount]),
    "",
    csvRow(["GST Rate-wise Summary"]),
    csvRow(["GST Rate", "Net Taxable", "CGST", "SGST", "IGST", "Net GST"]),
    ...rateSummary.map((row) =>
      csvRow([
        `${row.gstRate}%`,
        row.taxableAmount,
        row.cgstAmount,
        row.sgstAmount,
        row.igstAmount,
        row.gstAmount
      ])
    ),
    "",
    csvRow(["Detailed Transactions"]),
    csvRow([
      "Type",
      "Reference",
      "Sale Reference",
      "Date",
      "Customer",
      "Taxable Amount",
      "GST Rates",
      "CGST",
      "SGST",
      "IGST",
      "Total GST",
      "Final Amount"
    ]),
    ...transactions.map((transaction) => {
      const rates = [
        ...new Set(
          (transaction.taxBreakdown || [])
            .map((entry) => entry.taxRate)
            .filter((rate) => rate != null)
        )
      ]
        .map((rate) => `${rate}%`)
        .join(", ");
      return csvRow([
        transaction.transactionType,
        transaction.reference,
        transaction.saleReference,
        transaction.transactionDate,
        transaction.customerName,
        transaction.taxableAmount,
        rates,
        transaction.cgstAmount,
        transaction.sgstAmount,
        transaction.igstAmount,
        transaction.taxTotal,
        transaction.finalAmount
      ]);
    })
  ];
  return `\uFEFF${lines.join("\r\n")}`;
};
