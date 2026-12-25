import PDFDocument from "pdfkit";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const LEFT = 44;
const RIGHT = PAGE_WIDTH - LEFT;
const CONTENT_WIDTH = RIGHT - LEFT;
const COLUMN_WIDTH = [130, 62, 43, 72, 65, 56, 79];
const COLUMN_X = COLUMN_WIDTH.map(
  (_, index) =>
    LEFT + COLUMN_WIDTH.slice(0, index).reduce((total, width) => total + width, 0)
);

const text = (value, fallback = "—") =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;

const currency = (value) => {
  const amount = Number(value);
  return `INR ${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`;
};

const formatSaleDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
};

const discountDescription = (discount) => {
  if (!discount || discount.type === "none") return "";
  return discount.type === "percentage"
    ? `Manual discount (${discount.value}%)`
    : "Manual discount";
};

export const generateSaleInvoicePdf = (sale) =>
  new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      margin: LEFT,
      compress: false,
      info: {
        Title: `Invoice ${text(sale.saleNumber, "Sale")}`,
        Author: "SmartMart",
        Subject: "Saved sale invoice"
      }
    });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));

    const drawTableHeader = (top) => {
      document
        .save()
        .rect(LEFT, top, CONTENT_WIDTH, 24)
        .fill("#eef2ff")
        .restore();
      document.font("Helvetica-Bold").fontSize(8).fillColor("#334155");
      ["Product", "SKU", "Qty", "Unit price", "Discount", "Tax", "Line total"].forEach(
        (heading, index) => {
          document.text(
            heading,
            COLUMN_X[index] + (index === 0 ? 6 : 2),
            top + 8,
            {
              width: COLUMN_WIDTH[index] - 4,
              align: index > 1 ? "right" : "left",
              lineBreak: false
            }
          );
        }
      );
      document
        .moveTo(LEFT, top + 24)
        .lineTo(RIGHT, top + 24)
        .lineWidth(0.5)
        .strokeColor("#cbd5e1")
        .stroke();
      return top + 32;
    };

    document.font("Helvetica-Bold").fontSize(22).fillColor("#111827");
    document.text("SmartMart", LEFT, 42, { width: 300 });
    document.font("Helvetica").fontSize(9).fillColor("#64748b");
    document.text("SALES INVOICE", LEFT, 70);

    document.font("Helvetica-Bold").fontSize(18).fillColor("#4338ca");
    document.text("INVOICE", 360, 43, { width: 190, align: "right" });
    document.font("Helvetica").fontSize(9).fillColor("#334155");
    document.text(`Invoice no: ${text(sale.saleNumber)}`, 330, 72, {
      width: 220,
      align: "right"
    });
    document.text(`Date: ${formatSaleDate(sale.saleDate || sale.createdAt)}`, 330, 88, {
      width: 220,
      align: "right"
    });
    document.text(`Sale ID: ${text(String(sale._id || ""))}`, 330, 104, {
      width: 220,
      align: "right"
    });

    document
      .moveTo(LEFT, 126)
      .lineTo(RIGHT, 126)
      .lineWidth(1)
      .strokeColor("#e2e8f0")
      .stroke();

    document.font("Helvetica-Bold").fontSize(10).fillColor("#111827");
    document.text("Bill to", LEFT, 143);
    document.font("Helvetica").fontSize(9).fillColor("#475569");
    document.text(text(sale.customerName, "Walk-in Customer"), LEFT, 160);
    if (sale.customerMobile) {
      document.text(`Mobile: ${text(sale.customerMobile)}`, LEFT, 175);
    }

    document.font("Helvetica-Bold").fontSize(10).fillColor("#111827");
    document.text("Cashier", 330, 143);
    document.font("Helvetica").fontSize(9).fillColor("#475569");
    document.text(text(sale.soldBy?.name), 330, 160);
    if (sale.soldBy?.role) {
      document.text(`Role: ${text(sale.soldBy.role)}`, 330, 175);
    }

    let y = drawTableHeader(205);
    document.font("Helvetica").fontSize(8.5).fillColor("#1e293b");
    for (const item of sale.items || []) {
      const productName = text(item.productName);
      const barcode = text(item.barcode, "");
      const rowValues = [
        barcode ? `${productName}\nBarcode: ${barcode}` : productName,
        text(item.sku),
        `${item.quantity} ${text(item.unit, "")}`.trim(),
        currency(item.unitSellingPrice),
        currency(item.lineDiscount),
        currency(item.taxBreakdown?.totalTax),
        currency(item.lineTotal)
      ];
      const rowHeight = Math.max(
        26,
        ...rowValues.map(
          (value, index) =>
            document.heightOfString(value, {
              width: COLUMN_WIDTH[index] - (index === 0 ? 10 : 8),
              font: "Helvetica",
              size: 8.5
            }) + 14
        )
      );
      if (y + rowHeight > PAGE_HEIGHT - 115) {
        document.addPage();
        y = drawTableHeader(LEFT);
        document.font("Helvetica").fontSize(8.5).fillColor("#1e293b");
      }
      document
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor("#1e293b")
        .text(productName, COLUMN_X[0] + 5, y + 3, {
          width: COLUMN_WIDTH[0] - 10
        });
      if (barcode) {
        const productNameHeight = document.heightOfString(productName, {
          width: COLUMN_WIDTH[0] - 10,
          font: "Helvetica",
          size: 8.5
        });
        document
          .fontSize(7)
          .fillColor("#64748b")
          .text(`Barcode: ${barcode}`, COLUMN_X[0] + 5, y + 4 + productNameHeight, {
            width: COLUMN_WIDTH[0] - 10
          });
      }
      for (let index = 1; index < rowValues.length; index += 1) {
        document
          .font("Helvetica")
          .fontSize(8)
          .fillColor("#1e293b")
          .text(rowValues[index], COLUMN_X[index] + 2, y + 3, {
            width: COLUMN_WIDTH[index] - 4,
            align: "right"
          });
      }
      document
        .moveTo(LEFT, y + rowHeight)
        .lineTo(RIGHT, y + rowHeight)
        .lineWidth(0.4)
        .strokeColor("#e2e8f0")
        .stroke();
      y += rowHeight;
    }

    const taxRowCount = (sale.taxBreakdown || []).reduce((total, entry) => {
      const breakdown = entry.taxBreakdown || {};
      return (
        total +
        1 +
        (breakdown.cgstAmount != null ? 1 : 0) +
        (breakdown.sgstAmount != null ? 1 : 0) +
        (breakdown.igstAmount != null ? 1 : 0) +
        1
      );
    }, 0);
    const summaryHeight =
      190 +
      taxRowCount * 14 +
      (sale.coupon?.description ? 20 : 0) +
      (sale.loyaltyRedeemedAmount > 0 ? 18 : 0) +
      (sale.loyaltyEarnedPoints > 0 ? 18 : 0) +
      (sale.payments?.length ? 36 : 0) +
      (sale.notes ? 50 : 0);
    if (y + summaryHeight > PAGE_HEIGHT - LEFT) {
      document.addPage();
      y = LEFT;
    }
    y += 18;
    const labelX = 315;
    const valueX = 430;
    const summaryRow = (label, amount, options = {}) => {
      document
        .font(options.bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(options.size || 9)
        .fillColor(options.color || "#334155")
        .text(label, labelX, y, { width: 155 });
      document
        .font(options.bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(options.size || 9)
        .fillColor(options.color || "#334155")
        .text(currency(amount), valueX, y, { width: 120, align: "right" });
      const labelHeight = document.heightOfString(label, {
        width: 155,
        font: options.bold ? "Helvetica-Bold" : "Helvetica",
        size: options.size || 9
      });
      y += Math.max(options.gap || 16, labelHeight + 3);
    };

    document
      .moveTo(labelX, y - 5)
      .lineTo(RIGHT, y - 5)
      .lineWidth(0.8)
      .strokeColor("#cbd5e1")
      .stroke();
    summaryRow("Subtotal", sale.subtotal);
    if (sale.discount?.amount > 0) {
      summaryRow(discountDescription(sale.discount), -sale.discount.amount);
    }
    if (sale.coupon) {
      const couponLabel =
        sale.coupon.discountType === "percentage"
          ? `Coupon ${sale.coupon.code} (${sale.coupon.discountValue}%)`
          : `Coupon ${sale.coupon.code} (fixed)`;
      summaryRow(couponLabel, -sale.coupon.discountAmount);
      if (sale.coupon.description) {
        document
          .font("Helvetica-Oblique")
          .fontSize(8)
          .fillColor("#64748b")
          .text(text(sale.coupon.description), labelX, y - 4, {
            width: 235
          });
        y += 8;
      }
    }
    summaryRow("Total discount", sale.totalDiscount);
    summaryRow("Taxable amount", sale.taxableAmount);

    document
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#111827")
      .text("GST breakdown", LEFT, y + 2);
    y += 18;
    for (const entry of sale.taxBreakdown || []) {
      const breakdown = entry.taxBreakdown || {};
      summaryRow(`GST ${entry.taxRate}% · taxable`, entry.taxableAmount, {
        size: 8,
        gap: 13
      });
      if (breakdown.cgstAmount != null) {
        summaryRow("CGST", breakdown.cgstAmount, { size: 8, gap: 13 });
      }
      if (breakdown.sgstAmount != null) {
        summaryRow("SGST", breakdown.sgstAmount, { size: 8, gap: 13 });
      }
      if (breakdown.igstAmount != null) {
        summaryRow("IGST", breakdown.igstAmount, { size: 8, gap: 13 });
      }
      summaryRow("GST total", breakdown.totalTax, { size: 8, gap: 14 });
    }
    summaryRow("Total tax", sale.taxTotal, { bold: true, gap: 20 });
    if (sale.loyaltyRedeemedAmount > 0) {
      summaryRow(
        `Loyalty points redemption (${sale.loyaltyRedeemedPoints})`,
        -sale.loyaltyRedeemedAmount
      );
    }
    if (sale.loyaltyEarnedPoints > 0) {
      document
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#334155")
        .text("Loyalty points earned", labelX, y, { width: 155 });
      document
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#334155")
        .text(`${sale.loyaltyEarnedPoints} points`, valueX, y, {
          width: 120,
          align: "right"
        });
      y += 16;
    }
    document
      .save()
      .rect(labelX - 8, y - 3, RIGHT - labelX + 8, 30)
      .fill("#eef2ff")
      .restore();
    summaryRow("FINAL TOTAL", sale.totalAmount, {
      bold: true,
      size: 12,
      color: "#312e81",
      gap: 36
    });
    const payment = sale.payments?.[0];
    if (payment) {
      document
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor("#334155")
        .text(
          `Payment method: ${payment.mode === "razorpay" ? "Razorpay" : payment.mode}`,
          labelX,
          y,
          { width: 155 }
        );
      y += 14;
      if (payment.reference) {
        document
          .font("Helvetica")
          .fontSize(7)
          .fillColor("#64748b")
          .text(`Payment reference: ${text(payment.reference)}`, labelX, y, {
            width: RIGHT - labelX
          });
        y += 12;
      }
    }

    if (sale.notes) {
      document.font("Helvetica-Bold").fontSize(8).fillColor("#334155");
      document.text("Notes", LEFT, y + 4);
      document.font("Helvetica").fontSize(8).fillColor("#475569");
      document.text(text(sale.notes), LEFT, y + 17, {
        width: CONTENT_WIDTH
      });
      y = document.y + 10;
    }
    document
      .font("Helvetica-Oblique")
      .fontSize(8)
      .fillColor("#94a3b8")
      .text("This is a computer-generated invoice.", LEFT, Math.min(y + 8, PAGE_HEIGHT - 50), {
        width: CONTENT_WIDTH,
        align: "center"
      });

    document.end();
  });
