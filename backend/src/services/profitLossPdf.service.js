import PDFDocument from "pdfkit";

const money = (value) =>
  value == null
    ? "Unavailable"
    : `INR ${Number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;

const formatDate = (value) => {
  if (!value) return "All dates";
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime())
    ? "Not specified"
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeZone: "UTC"
      }).format(date);
};

const line = (doc, label, value, { strong = false, color = "#0f172a" } = {}) => {
  const y = doc.y;
  doc
    .font(strong ? "Helvetica-Bold" : "Helvetica")
    .fontSize(10)
    .fillColor(color)
    .text(label, 48, y, { width: 330 });
  doc
    .font(strong ? "Helvetica-Bold" : "Helvetica")
    .fontSize(10)
    .fillColor(color)
    .text(money(value), 390, y, { width: 155, align: "right" });
  doc.moveDown(0.7);
};

export const generateProfitLossPdf = (report) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 42, right: 48, bottom: 42, left: 48 },
      info: {
        Title: "SmartMart Profit & Loss Report",
        Author: "SmartMart"
      }
    });
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const { summary, period } = report;
    doc
      .font("Helvetica-Bold")
      .fontSize(20)
      .fillColor("#1e3a8a")
      .text("SmartMart", { continued: true })
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#64748b")
      .text("  |  Financial reporting");
    doc.moveDown(0.5);
    doc.font("Helvetica-Bold").fontSize(16).fillColor("#0f172a")
      .text("Profit & Loss Report");
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#64748b")
      .text(`${formatDate(period.dateFrom)} to ${formatDate(period.dateTo)}`);
    doc
      .fontSize(8)
      .text(`Generated ${new Date().toISOString()}`);
    doc.moveDown(1.2);

    const rows = [
      ["Total Revenue", summary.totalRevenue],
      ["Sales Returns", summary.salesReturns],
      ["Total Discounts", summary.totalDiscounts],
      ["Net Revenue", summary.netRevenue, true],
      ["Cost of Goods Sold", summary.costOfGoodsSold],
      ["Gross Profit", summary.grossProfit, true],
      ["Operating Expenses", summary.operatingExpenses],
      ["Net Profit / Loss", summary.netProfit, true]
    ];
    for (const [label, value, strong] of rows) {
      line(doc, label, value, {
        strong,
        color:
          (label === "Gross Profit" || label === "Net Profit / Loss") &&
          value != null
            ? Number(value) < 0
              ? "#b91c1c"
              : "#047857"
            : "#0f172a"
      });
    }

    if (!summary.costCoverage.complete) {
      doc
        .moveDown(0.3)
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#b45309")
        .text(
          `Profit figures are unavailable: ${summary.costCoverage.unknownLines} sale or return line(s) do not have a reliable historical cost snapshot.`
        );
    }

    doc.moveDown(1.2);
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#1e3a8a")
      .text("Expense Category Breakdown");
    doc.moveDown(0.5);
    if (report.expensesByCategory.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#64748b")
        .text("No operating expenses recorded for this reporting period.");
    } else {
      for (const expense of report.expensesByCategory) {
        line(doc, expense.category, expense.value);
      }
    }
    doc.end();
  });
