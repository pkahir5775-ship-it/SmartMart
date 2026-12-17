import PDFDocument from "pdfkit";

const MARGIN = 34;
const TOP = 38;
const FONT_SIZE = 7.5;
const BORDER = "#cbd5e1";
const INDIGO = "#1e3a8a";
const CONTENT_WIDTH = (pageWidth) => pageWidth - MARGIN * 2;

const text = (value, fallback = "Not recorded") =>
  value == null || String(value).trim() === "" ? fallback : String(value).trim();

const amount = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const currency = (value) => `INR ${amount(value).toFixed(2)}`;

const formatDateOnly = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
};

const reportDateRange = (dateFrom, dateTo) => {
  if (!dateFrom && !dateTo) return "All dates";
  return `From ${formatDateOnly(dateFrom) || "Beginning"} To ${
    formatDateOnly(dateTo) || "Present"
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

const formatTransactionDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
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
    .join(", ") || "—";

const customerTotals = (transactions) => {
  const customers = new Map();
  for (const transaction of transactions) {
    const name = text(transaction.customerName);
    if (!customers.has(name)) {
      customers.set(name, {
        customer: name,
        salesAmount: 0,
        returnAmount: 0,
        taxableAmount: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        gstAmount: 0,
        netAmount: 0
      });
    }

    const row = customers.get(name);
    const isReturn = transaction.transactionType === "return";
    const sign = isReturn ? -1 : 1;
    if (isReturn) row.returnAmount += amount(transaction.finalAmount);
    else row.salesAmount += amount(transaction.finalAmount);
    row.taxableAmount += sign * amount(transaction.taxableAmount);
    row.cgstAmount += sign * amount(transaction.cgstAmount);
    row.sgstAmount += sign * amount(transaction.sgstAmount);
    row.igstAmount += sign * amount(transaction.igstAmount);
    row.gstAmount += sign * amount(transaction.taxTotal);
    row.netAmount += sign * amount(transaction.finalAmount);
  }
  return [...customers.values()].sort((left, right) =>
    left.customer.localeCompare(right.customer)
  );
};

export const generateGstReportPdf = (
  report,
  { dateFrom = "", dateTo = "", gstRate = "", generatedAt = new Date() } = {}
) =>
  new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: MARGIN,
      bufferPages: true,
      compress: false,
      info: {
        Title: "SmartMart Detailed GST Report",
        Author: "SmartMart",
        Subject: "Saved sale and return tax snapshots"
      }
    });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));

    const pageWidth = document.page.width;
    const width = CONTENT_WIDTH(pageWidth);
    const contentBottom = document.page.height - MARGIN - 25;
    const summary = report.summary || {};
    const transactions = report.transactions || [];
    let y = TOP;

    const startPage = () => {
      document.addPage();
      y = TOP;
    };

    const drawReportHeading = () => {
      document.font("Helvetica-Bold").fontSize(18).fillColor("#111827");
      document.text("SmartMart", MARGIN, y, { lineBreak: false });
      document.font("Helvetica-Bold").fontSize(13).fillColor(INDIGO);
      document.text("DETAILED GST REPORT", MARGIN + 180, y + 3, {
        width: width - 180,
        align: "right",
        lineBreak: false
      });
      y += 30;

      document
        .save()
        .roundedRect(MARGIN, y, width, 34, 5)
        .fill("#eef2ff")
        .restore();
      document.font("Helvetica-Bold").fontSize(11).fillColor("#312e81");
      document.text(reportDateRange(dateFrom, dateTo), MARGIN + 12, y + 10, {
        width: width - 24,
        lineBreak: false
      });
      y += 43;
      document.font("Helvetica").fontSize(8).fillColor("#64748b");
      document.text(`Generated: ${formatGeneratedAt(generatedAt)}`, MARGIN, y, {
        lineBreak: false
      });
      document.text(
        `GST rate filter: ${gstRate === "" || gstRate == null ? "All rates" : `${gstRate}%`}`,
        MARGIN + width * 0.52,
        y,
        { width: width * 0.48, align: "right", lineBreak: false }
      );
      y += 21;
    };

    const drawSectionTitle = (title) => {
      if (y + 50 > contentBottom) startPage();
      document.font("Helvetica-Bold").fontSize(10).fillColor("#1e293b");
      document.text(title, MARGIN, y, { lineBreak: false });
      y += 17;
    };

    const drawTableHeader = (columns, widths, height) => {
      let x = MARGIN;
      columns.forEach((column, index) => {
        const cellWidth = widths[index];
        document.save().rect(x, y, cellWidth, height).fill(INDIGO).restore();
        document
          .rect(x, y, cellWidth, height)
          .lineWidth(0.45)
          .strokeColor("#ffffff")
          .stroke();
        document.font("Helvetica-Bold").fontSize(7).fillColor("#ffffff");
        document.text(column.label, x + 4, y + 5, {
          width: cellWidth - 8,
          height: height - 8,
          align: column.align || "left",
          lineGap: 1
        });
        x += cellWidth;
      });
      y += height;
    };

    const drawTable = ({ title, columns, weights, rows, minRowHeight = 19 }) => {
      drawSectionTitle(title);
      const widths = weights.map((weight) => (width * weight) / 100);
      document.font("Helvetica-Bold").fontSize(7);
      const headerHeight = Math.max(
        25,
        ...columns.map(
          (column, index) =>
            document.heightOfString(column.label, {
              width: widths[index] - 8,
              font: "Helvetica-Bold",
              size: 7
            }) + 9
        )
      );
      if (y + headerHeight + minRowHeight > contentBottom) startPage();
      drawTableHeader(columns, widths, headerHeight);

      rows.forEach((row, rowIndex) => {
        const cells = row.cells.map((cell) => text(cell, ""));
        const rowHeight = Math.max(
          minRowHeight,
          ...cells.map((cell, index) =>
            document.heightOfString(cell, {
              width: widths[index] - 8,
              font: "Helvetica",
              size: FONT_SIZE,
              lineGap: 1
            }) + 8
          )
        );
        if (y + rowHeight > contentBottom) {
          startPage();
          drawTableHeader(columns, widths, headerHeight);
        }

        let x = MARGIN;
        cells.forEach((cell, index) => {
          const cellWidth = widths[index];
          const fill =
            row.type === "return" && index === 0
              ? "#fef3c7"
              : row.type === "sale" && index === 0
                ? "#dcfce7"
                : rowIndex % 2 === 0
                  ? "#f8fafc"
                  : "#ffffff";
          document.save().rect(x, y, cellWidth, rowHeight).fill(fill).restore();
          document
            .rect(x, y, cellWidth, rowHeight)
            .lineWidth(0.35)
            .strokeColor(BORDER)
            .stroke();
          document
            .font(index === 0 && row.type ? "Helvetica-Bold" : "Helvetica")
            .fontSize(FONT_SIZE)
            .fillColor(row.type === "return" && index === 0 ? "#92400e" : "#334155")
            .text(cell, x + 4, y + 4, {
              width: cellWidth - 8,
              height: rowHeight - 8,
              align: columns[index].align || "left",
              lineGap: 1
            });
          x += cellWidth;
        });
        y += rowHeight;
      });
      y += 13;
    };

    drawReportHeading();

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
    ].map(([label, value]) => ({ cells: [label, currency(value)] }));
    drawTable({
      title: "GST Summary",
      columns: [
        { label: "Summary Metric" },
        { label: "Amount", align: "right" }
      ],
      weights: [72, 28],
      rows: summaryRows
    });

    const rateRows = (report.rateSummary || []).map((row) => ({
      cells: [
        `${text(row.gstRate, "0")}%`,
        currency(row.taxableAmount),
        currency(row.cgstAmount),
        currency(row.sgstAmount),
        currency(row.igstAmount),
        currency(row.gstAmount)
      ]
    }));
    drawTable({
      title: "GST Rate-wise Breakdown",
      columns: [
        { label: "GST Rate" },
        { label: "Net Taxable", align: "right" },
        { label: "CGST", align: "right" },
        { label: "SGST", align: "right" },
        { label: "IGST", align: "right" },
        { label: "Total GST", align: "right" }
      ],
      weights: [10, 20, 17, 17, 17, 19],
      rows: rateRows.length ? rateRows : [{ cells: ["No GST rate data", "", "", "", "", ""] }]
    });

    const pageText = `Page ${report.pagination?.page || 1} of ${
      report.pagination?.totalPages || 1
    } · ${report.pagination?.total ?? transactions.length} matching transactions`;
    const customerRows = customerTotals(transactions).map((customer) => ({
      cells: [
        customer.customer,
        currency(customer.salesAmount),
        currency(customer.returnAmount),
        currency(customer.taxableAmount),
        currency(customer.cgstAmount),
        currency(customer.sgstAmount),
        currency(customer.igstAmount),
        currency(customer.gstAmount),
        currency(customer.netAmount)
      ]
    }));
    drawTable({
      title: `Customer-wise Summary (${pageText})`,
      columns: [
        { label: "Customer" },
        { label: "Sales", align: "right" },
        { label: "Returns", align: "right" },
        { label: "Net Taxable", align: "right" },
        { label: "CGST", align: "right" },
        { label: "SGST", align: "right" },
        { label: "IGST", align: "right" },
        { label: "Net GST", align: "right" },
        { label: "Net Final", align: "right" }
      ],
      weights: [20, 10, 10, 12, 9, 9, 9, 10, 11],
      rows: customerRows.length
        ? customerRows
        : [{ cells: ["No customer transactions", "", "", "", "", "", "", "", ""] }]
    });

    const transactionRows = transactions.map((transaction) => {
      const isReturn = transaction.transactionType === "return";
      return {
        type: isReturn ? "return" : "sale",
        cells: [
          isReturn ? "RETURN" : "SALE",
          text(transaction.reference, "—"),
          text(transaction.saleReference, "—"),
          formatTransactionDate(transaction.transactionDate),
          text(transaction.customerName),
          taxRates(transaction),
          currency(transaction.taxableAmount),
          currency(transaction.cgstAmount),
          currency(transaction.sgstAmount),
          currency(transaction.igstAmount),
          currency(transaction.taxTotal),
          currency(transaction.finalAmount)
        ]
      };
    });
    drawTable({
      title: `Transaction Details (${pageText})`,
      columns: [
        { label: "Type" },
        { label: "Invoice / Return Ref" },
        { label: "Original Sale Ref" },
        { label: "Date & Time" },
        { label: "Customer" },
        { label: "Rate(s)" },
        { label: "Taxable", align: "right" },
        { label: "CGST", align: "right" },
        { label: "SGST", align: "right" },
        { label: "IGST", align: "right" },
        { label: "Total GST", align: "right" },
        { label: "Final / Refund", align: "right" }
      ],
      weights: [6, 12, 10, 10, 13, 5, 9, 7, 7, 6, 7, 8],
      rows: transactionRows.length
        ? transactionRows
        : [{ cells: ["No transactions", "", "", "", "", "", "", "", "", "", "", ""] }]
    });

    const pageRange = document.bufferedPageRange();
    for (let index = 0; index < pageRange.count; index += 1) {
      document.switchToPage(pageRange.start + index);
      const footerY = document.page.height - MARGIN + 7;
      document
        .moveTo(MARGIN, footerY - 5)
        .lineTo(document.page.width - MARGIN, footerY - 5)
        .lineWidth(0.5)
        .strokeColor(BORDER)
        .stroke();
      document.font("Helvetica").fontSize(7).fillColor("#64748b");
      document.text("SmartMart | Detailed GST Report", MARGIN, footerY, {
        lineBreak: false
      });
      document.text(
        `Page ${index + 1} of ${pageRange.count}`,
        MARGIN,
        footerY,
        { width, align: "right", lineBreak: false }
      );
    }

    document.end();
  });
