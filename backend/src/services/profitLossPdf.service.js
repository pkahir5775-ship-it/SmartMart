import PDFDocument from "pdfkit";

const MARGIN = 42;
const FOOTER_SPACE = 34;
const COLORS = {
  navy: "#17365d",
  navyDark: "#102a43",
  blue: "#315b8a",
  text: "#243447",
  muted: "#64748b",
  border: "#d5dee8",
  soft: "#f4f7fb",
  green: "#166534",
  greenFill: "#e8f5ee",
  red: "#b42318",
  redFill: "#fdecec",
  amber: "#92400e",
  amberFill: "#fff5d6",
  white: "#ffffff"
};

const money = (value) => {
  if (value == null || !Number.isFinite(Number(value))) return "Unavailable";
  return `INR ${Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
};

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC"
      }).format(date);
};

const formatPeriod = ({ dateFrom, dateTo }) => {
  const from = formatDate(dateFrom);
  const to = formatDate(dateTo);
  if (!from && !to) return "All dates";
  if (from && to) return `${from} to ${to}`;
  return from ? `From ${from}` : `Through ${to}`;
};

const formatGeneratedAt = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata"
  }).format(value);

const profitColor = (value) =>
  value == null ? COLORS.amber : Number(value) < 0 ? COLORS.red : COLORS.green;

const profitFill = (value) =>
  value == null
    ? COLORS.amberFill
    : Number(value) < 0
      ? COLORS.redFill
      : COLORS.greenFill;

export const generateProfitLossPdf = (
  report,
  { generatedAt = new Date() } = {}
) =>
  new Promise((resolve, reject) => {
    if (!report?.summary || !report?.period) {
      reject(new TypeError("A complete profit and loss report is required."));
      return;
    }

    const generatedDate = new Date(generatedAt);
    if (Number.isNaN(generatedDate.getTime())) {
      reject(new TypeError("A valid report generation date is required."));
      return;
    }

    const chunks = [];
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
      bufferPages: true,
      info: {
        Title: "SmartMart Profit & Loss Report",
        Author: "SmartMart",
        Subject: "Profit and loss report"
      }
    });
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const { summary, period } = report;
    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - MARGIN * 2;
    const contentBottom = () => doc.page.height - MARGIN - FOOTER_SPACE;
    let y = MARGIN;

    const drawRunningHeader = () => {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLORS.navy)
        .text("SMARTMART  |  PROFIT & LOSS REPORT", MARGIN, 25, {
          width: contentWidth,
          lineBreak: false
        });
      doc
        .moveTo(MARGIN, 40)
        .lineTo(pageWidth - MARGIN, 40)
        .lineWidth(0.6)
        .strokeColor(COLORS.border)
        .stroke();
    };

    const addPage = () => {
      doc.addPage();
      drawRunningHeader();
      y = 55;
    };

    const ensureSpace = (height) => {
      if (y + height > contentBottom()) addPage();
    };

    const drawSectionTitle = (title) => {
      ensureSpace(30);
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(COLORS.navyDark)
        .text(title, MARGIN, y, { width: contentWidth });
      y += 21;
    };

    const drawTableHeader = () => {
      const height = 25;
      doc.save().rect(MARGIN, y, contentWidth, height).fill(COLORS.navy).restore();
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(COLORS.white)
        .text("Financial metric", MARGIN + 9, y + 8, {
          width: contentWidth * 0.65
        })
        .text("Reported amount", MARGIN + contentWidth * 0.65, y + 8, {
          width: contentWidth * 0.35 - 9,
          align: "right"
        });
      y += height;
    };

    const drawTableRow = ({ label, value, highlight = false, warning = false }, index) => {
      const labelWidth = contentWidth * 0.65 - 18;
      const valueWidth = contentWidth * 0.35 - 18;
      doc.font(highlight ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      const labelHeight = doc.heightOfString(label, {
        width: labelWidth,
        lineGap: 1
      });
      doc.font(highlight ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      const valueText = money(value);
      const valueHeight = doc.heightOfString(valueText, {
        width: valueWidth,
        align: "right"
      });
      const height = Math.max(25, labelHeight + 12, valueHeight + 12);
      if (y + height > contentBottom()) {
        addPage();
        drawSectionTitle("Financial Summary (continued)");
        drawTableHeader();
      }

      const fill = highlight
        ? profitFill(value)
        : index % 2 === 0
          ? COLORS.soft
          : COLORS.white;
      doc.save().rect(MARGIN, y, contentWidth, height).fill(fill).restore();
      doc
        .rect(MARGIN, y, contentWidth, height)
        .lineWidth(0.4)
        .strokeColor(COLORS.border)
        .stroke();
      doc
        .font(highlight ? "Helvetica-Bold" : "Helvetica")
        .fontSize(9)
        .fillColor(warning ? COLORS.amber : COLORS.text)
        .text(label, MARGIN + 9, y + 6, {
          width: labelWidth,
          lineGap: 1
        });
      doc
        .font(highlight ? "Helvetica-Bold" : "Helvetica")
        .fontSize(9)
        .fillColor(highlight ? profitColor(value) : COLORS.text)
        .text(valueText, MARGIN + contentWidth * 0.65, y + 6, {
          width: valueWidth,
          align: "right",
          lineGap: 1
        });
      y += height;
    };

    const drawCard = (x, top, width, height, label, value) => {
      const isProfit = label === "Gross Profit" || label === "Net Profit / Loss";
      const fill = isProfit ? profitFill(value) : COLORS.soft;
      const accent = isProfit ? profitColor(value) : COLORS.blue;
      doc.save().roundedRect(x, top, width, height, 5).fill(fill).restore();
      doc
        .roundedRect(x, top, width, height, 5)
        .lineWidth(0.7)
        .strokeColor(COLORS.border)
        .stroke();
      doc.save().rect(x, top, 4, height).fill(accent).restore();
      doc
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor(COLORS.muted)
        .text(label.toUpperCase(), x + 11, top + 9, {
          width: width - 18,
          lineBreak: false
        });
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(accent)
        .text(money(value), x + 11, top + 24, {
          width: width - 18,
          lineBreak: false,
          ellipsis: true
        });
    };

    doc
      .font("Helvetica-Bold")
      .fontSize(20)
      .fillColor(COLORS.navy)
      .text("SmartMart", MARGIN, y, { lineBreak: false });
    doc
      .font("Helvetica-Bold")
      .fontSize(15)
      .fillColor(COLORS.navyDark)
      .text("PROFIT & LOSS REPORT", MARGIN, y + 31, { lineBreak: false });
    y += 56;
    doc
      .save()
      .roundedRect(MARGIN, y, contentWidth, 44, 5)
      .fill(COLORS.soft)
      .restore();
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(COLORS.navyDark)
      .text(formatPeriod(period), MARGIN + 12, y + 9, {
        width: contentWidth - 24
      });
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLORS.muted)
      .text(`Generated ${formatGeneratedAt(generatedDate)}`, MARGIN + 12, y + 25, {
        width: contentWidth - 24
      });
    y += 57;

    const cards = [
      ["Net Revenue", summary.netRevenue],
      ["Cost of Goods Sold", summary.costOfGoodsSold],
      ["Gross Profit", summary.grossProfit],
      ["Operating Expenses", summary.operatingExpenses],
      ["Net Profit / Loss", summary.netProfit]
    ];
    const columns = 3;
    const gap = 9;
    const cardWidth = (contentWidth - gap * (columns - 1)) / columns;
    const cardHeight = 48;
    cards.forEach(([label, value], index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      drawCard(
        MARGIN + column * (cardWidth + gap),
        y + row * (cardHeight + gap),
        cardWidth,
        cardHeight,
        label,
        value
      );
    });
    y += 2 * cardHeight + gap + 14;

    drawSectionTitle("Revenue and Profit Summary");
    drawTableHeader();
    const financialRows = [
      { label: "Total Revenue", value: summary.totalRevenue },
      { label: "Sales Returns", value: summary.salesReturns },
      { label: "Total Discounts", value: summary.totalDiscounts },
      { label: "Net Revenue", value: summary.netRevenue },
      { label: "Cost of Goods Sold (COGS)", value: summary.costOfGoodsSold },
      { label: "Gross Profit", value: summary.grossProfit, highlight: true },
      { label: "Operating Expenses", value: summary.operatingExpenses },
      { label: "Net Profit / Loss", value: summary.netProfit, highlight: true }
    ];
    financialRows.forEach((row, index) => drawTableRow(row, index));

    if (!summary.costCoverage.complete) {
      const message =
        `Historical cost coverage is incomplete: ${summary.costCoverage.unknownLines} ` +
        "sale or return line(s) do not have a reliable cost snapshot. COGS and profit values " +
        "are shown as unavailable and have not been estimated.";
      const warningHeight = doc.heightOfString(message, {
        width: contentWidth - 24,
        font: "Helvetica",
        size: 8,
        lineGap: 2
      }) + 18;
      ensureSpace(warningHeight + 12);
      doc
        .save()
        .roundedRect(MARGIN, y + 10, contentWidth, warningHeight, 4)
        .fill(COLORS.amberFill)
        .restore();
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(COLORS.amber)
        .text(message, MARGIN + 12, y + 19, {
          width: contentWidth - 24,
          lineGap: 2
        });
      y += warningHeight + 18;
    }

    drawSectionTitle("Operating Expenses by Category");
    const drawExpenseTableHeader = () => {
      const height = 24;
      doc.save().rect(MARGIN, y, contentWidth, height).fill(COLORS.navy).restore();
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(COLORS.white)
        .text("Expense category", MARGIN + 9, y + 7, {
          width: contentWidth * 0.65
        })
        .text("Amount (INR)", MARGIN + contentWidth * 0.65, y + 7, {
          width: contentWidth * 0.35 - 9,
          align: "right"
        });
      y += height;
    };
    drawExpenseTableHeader();

    const expenseRows = Array.isArray(report.expensesByCategory)
      ? report.expensesByCategory
      : [];
    const rows = expenseRows.length
      ? expenseRows.map(({ category, value }) => ({
          label: String(category || "Other Expenses"),
          value
        }))
      : [{ label: "No operating expenses recorded", value: 0 }];
    rows.forEach((row, index) => {
      const labelWidth = contentWidth * 0.65 - 18;
      doc.font("Helvetica").fontSize(9);
      const height = Math.max(
        25,
        doc.heightOfString(row.label, { width: labelWidth }) + 12
      );
      if (y + height > contentBottom()) {
        addPage();
        drawSectionTitle("Operating Expenses by Category (continued)");
        drawExpenseTableHeader();
      }
      doc
        .save()
        .rect(MARGIN, y, contentWidth, height)
        .fill(index % 2 === 0 ? COLORS.soft : COLORS.white)
        .restore();
      doc
        .rect(MARGIN, y, contentWidth, height)
        .lineWidth(0.4)
        .strokeColor(COLORS.border)
        .stroke();
      doc.font("Helvetica").fontSize(9).fillColor(COLORS.text);
      doc.text(row.label, MARGIN + 9, y + 6, { width: labelWidth });
      doc.text(money(row.value), MARGIN + contentWidth * 0.65, y + 6, {
        width: contentWidth * 0.35 - 18,
        align: "right"
      });
      y += height;
    });

    if (y + 28 > contentBottom()) {
      addPage();
      drawSectionTitle("Operating Expenses by Category (continued)");
      drawExpenseTableHeader();
    }
    doc
      .save()
      .rect(MARGIN, y, contentWidth, 27)
      .fill(COLORS.soft)
      .restore();
    doc
      .rect(MARGIN, y, contentWidth, 27)
      .lineWidth(0.7)
      .strokeColor(COLORS.navy)
      .stroke();
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(COLORS.navyDark)
      .text("Total Operating Expenses", MARGIN + 9, y + 8, {
        width: contentWidth * 0.65
      })
      .text(money(summary.operatingExpenses), MARGIN + contentWidth * 0.65, y + 8, {
        width: contentWidth * 0.35 - 18,
        align: "right"
      });

    const pageRange = doc.bufferedPageRange();
    for (let index = 0; index < pageRange.count; index += 1) {
      doc.switchToPage(pageRange.start + index);
      const footerY = doc.page.height - MARGIN + 7;
      doc
        .moveTo(MARGIN, footerY - 5)
        .lineTo(pageWidth - MARGIN, footerY - 5)
        .lineWidth(0.5)
        .strokeColor(COLORS.border)
        .stroke();
      doc
        .font("Helvetica")
        .fontSize(7)
        .fillColor(COLORS.muted)
        .text("SmartMart | Profit & Loss Report", MARGIN, footerY, {
          lineBreak: false
        });
      doc.text(`Page ${index + 1} of ${pageRange.count}`, MARGIN, footerY, {
        width: contentWidth,
        align: "right",
        lineBreak: false
      });
    }

    doc.end();
  });
