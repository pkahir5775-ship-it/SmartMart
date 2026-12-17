import PDFDocument from "pdfkit";

const MARGIN = 30;
const INDIGO = "#17365d";
const BORDER = "#cbd5e1";
const ALT_ROW = "#f5f8fc";
const PAGE_WIDTH = (document) => document.page.width - MARGIN * 2;
const PAGE_BOTTOM = (document) => document.page.height - MARGIN - 25;

const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const text = (value, fallback = "—") =>
  value == null || String(value).trim() === "" ? fallback : String(value).trim();

const currency = (value) =>
  value == null ? "Not valued" : `INR ${number(value).toFixed(2)}`;

const formatDate = (value) => {
  if (!value) return "No expiry";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Invalid date";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(parsed);
};

const formatDateTime = (value) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(parsed);
};

const displayStatus = (value) =>
  String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) || "—";

const activeFilters = (filters = {}) => {
  const active = [];
  if (filters.search) active.push(`Product search: ${filters.search}`);
  if (filters.categoryId) {
    active.push(`Category: ${filters.categoryName || filters.categoryId}`);
  }
  if (filters.productId) {
    active.push(`Product: ${filters.productLabel || filters.productId}`);
  }
  if (filters.stockStatus && filters.stockStatus !== "all") {
    active.push(`Stock status: ${displayStatus(filters.stockStatus)}`);
  }
  if (filters.batchStatus && filters.batchStatus !== "all") {
    active.push(`Batch status: ${displayStatus(filters.batchStatus)}`);
  }
  return active.length ? active.join(" | ") : "No active filters";
};

const getFallbackRecords = (products) =>
  products.filter(
    (product) =>
      product.costSource === "product_cost" &&
      number(product.availableStockQuantity) > 0
  );

const getExceptionRows = (report) => {
  const products = report.products || [];
  const batches = report.batches || [];
  const rows = [];

  batches
    .filter((batch) => batch.costMissing)
    .forEach((batch) => {
      rows.push([
        "Missing / invalid purchase cost",
        batch.productName,
        batch.sku || batch.barcode,
        batch.batchNo,
        number(batch.remainingQuantity).toLocaleString("en-IN"),
        "Not recorded",
        "Not valued",
        "No usable batch cost is recorded; value is excluded from the known total."
      ]);
    });

  getFallbackRecords(products).forEach((product) => {
    rows.push([
      "Fallback valuation",
      product.name,
      product.sku || product.barcode,
      "No batch records",
      number(product.availableStockQuantity).toLocaleString("en-IN"),
      currency(product.purchaseCostPerUnit),
      currency(product.totalStockValuation),
      "Recorded product cost used because this product has no batch records."
    ]);
  });

  products
    .filter(
      (product) =>
        number(product.unvaluedStockQuantity) > 0 &&
        product.quantitySource === "product_total_stock"
    )
    .forEach((product) => {
      rows.push([
        "Unvalued stock quantity",
        product.name,
        product.sku || product.barcode,
        "No batch records",
        number(product.unvaluedStockQuantity).toLocaleString("en-IN"),
        "Not recorded",
        "Not valued",
        "No usable product cost is recorded; quantity is not estimated."
      ]);
    });

  return rows.length
    ? rows
    : [["No valuation exceptions", "—", "—", "—", "0", "—", "—", "All reported stock has usable cost coverage."]];
};

const textHeight = (document, value, width, fontSize, font = "Helvetica") => {
  document.font(font).fontSize(fontSize);
  return document.heightOfString(text(value), {
    width: Math.max(12, width),
    lineGap: 1
  });
};

export const generateStockValuationPdf = (report) =>
  new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: MARGIN,
      bufferPages: true,
      info: {
        Title: "SMARTMART - STOCK VALUATION REPORT",
        Author: "SmartMart",
        Subject: "Inventory valuation based on saved purchase costs"
      }
    });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));

    const width = PAGE_WIDTH(document);
    const summary = report.summary || {};
    const filters = report.filters || {};
    const products = report.products || [];
    const batches = report.batches || [];
    const generatedAt = report.generatedAt || new Date();
    const fallbackRecords = getFallbackRecords(products);
    const fallbackValue = fallbackRecords.reduce(
      (total, product) => total + number(product.totalStockValuation),
      0
    );
    const productCount = number(
      summary.totalProducts ?? report.pagination?.products?.total ?? products.length
    );
    const batchCount = number(report.pagination?.batches?.total ?? batches.length);
    let y = MARGIN;

    const drawRunningHeader = () => {
      document.font("Helvetica-Bold").fontSize(9).fillColor("#1f2937");
      document.text("SMARTMART - STOCK VALUATION REPORT", MARGIN, MARGIN, {
        lineBreak: false
      });
      document
        .moveTo(MARGIN, MARGIN + 15)
        .lineTo(MARGIN + width, MARGIN + 15)
        .strokeColor(BORDER)
        .lineWidth(0.6)
        .stroke();
      y = MARGIN + 23;
    };

    const addPage = () => {
      document.addPage();
      drawRunningHeader();
    };

    const ensureRoom = (height) => {
      if (y + height > PAGE_BOTTOM(document)) addPage();
    };

    const drawSectionTitle = (title) => {
      ensureRoom(25);
      document.font("Helvetica-Bold").fontSize(10).fillColor("#1e293b");
      document.text(title, MARGIN, y, { lineBreak: false });
      y += 17;
    };

    const drawTableHeader = (columns, widths) => {
      const fontSize = 7.5;
      const headerHeight = Math.max(
        24,
        ...columns.map((column, index) =>
          textHeight(document, column.label, widths[index] - 10, fontSize, "Helvetica-Bold")
        )
      ) + 8;
      let x = MARGIN;
      columns.forEach((column, index) => {
        const cellWidth = widths[index];
        document
          .save()
          .rect(x, y, cellWidth, headerHeight)
          .fill(INDIGO)
          .strokeColor("#ffffff")
          .lineWidth(0.4)
          .stroke()
          .restore();
        document.font("Helvetica-Bold").fontSize(fontSize).fillColor("#ffffff");
        document.text(column.label, x + 5, y + 5, {
          width: cellWidth - 10,
          height: headerHeight - 6,
          align: column.align || "left",
          lineGap: 1
        });
        x += cellWidth;
      });
      y += headerHeight;
    };

    const drawTableRows = (columns, widths, rows, title) => {
      const rowFontSize = 7.5;
      const sourceRows = rows.length ? rows : [["No matching records"]];
      sourceRows.forEach((row, rowIndex) => {
        const heights = columns.map((column, index) =>
          textHeight(document, row[index], widths[index] - 10, rowFontSize)
        );
        const rowHeight = Math.max(20, ...heights) + 6;
        if (y + rowHeight > PAGE_BOTTOM(document)) {
          addPage();
          document.font("Helvetica-Bold").fontSize(9).fillColor("#1e293b");
          document.text(title, MARGIN, y, { lineBreak: false });
          y += 16;
          drawTableHeader(columns, widths);
        }

        let x = MARGIN;
        columns.forEach((column, index) => {
          const cellWidth = widths[index];
          document
            .save()
            .rect(x, y, cellWidth, rowHeight)
            .fill(rowIndex % 2 === 0 ? ALT_ROW : "#ffffff")
            .strokeColor(BORDER)
            .lineWidth(0.35)
            .stroke()
            .restore();
          document.font("Helvetica").fontSize(rowFontSize).fillColor("#334155");
          document.text(text(row[index]), x + 5, y + 4, {
            width: cellWidth - 10,
            height: rowHeight - 5,
            align: column.align || "left",
            lineGap: 1
          });
          x += cellWidth;
        });
        y += rowHeight;
      });
      y += 6;
    };

    const drawTable = ({ title, columns, weights, rows }) => {
      const widths = weights.map((weight) => (weight / weights.reduce((sum, item) => sum + item, 0)) * width);
      ensureRoom(50);
      drawSectionTitle(title);
      drawTableHeader(columns, widths);
      drawTableRows(columns, widths, rows, title);
    };

    document.font("Helvetica-Bold").fontSize(19).fillColor("#111827");
    document.text("SMARTMART", MARGIN, y, { lineBreak: false });
    document.font("Helvetica-Bold").fontSize(13).fillColor(INDIGO);
    document.text("STOCK VALUATION REPORT", MARGIN + 205, y + 4, {
      width: width - 205,
      align: "right",
      lineBreak: false
    });
    y += 30;
    document
      .save()
      .roundedRect(MARGIN, y, width, 42, 5)
      .fill("#eef2f7")
      .restore();
    document.font("Helvetica-Bold").fontSize(8).fillColor("#334155");
    document.text(`As of: ${formatDate(generatedAt)}`, MARGIN + 11, y + 8, {
      width: width * 0.43,
      lineBreak: false
    });
    document.text(`Generated: ${formatDateTime(generatedAt)}`, MARGIN + width * 0.46, y + 8, {
      width: width * 0.5,
      lineBreak: false
    });
    y += 50;

    const filterLabel = `Applied filters: ${activeFilters(filters)}`;
    const filtersHeight = textHeight(document, filterLabel, width, 8) + 4;
    ensureRoom(filtersHeight + 4);
    document.font("Helvetica").fontSize(8).fillColor("#475569");
    document.text(filterLabel, MARGIN, y, {
      width,
      lineGap: 1
    });
    y += filtersHeight + 7;

    drawSectionTitle("Summary KPIs");
    const summaryItems = [
      ["Known stock value", currency(summary.totalStockValuation)],
      ["Total stock quantity", `${number(summary.totalStockQuantity).toLocaleString("en-IN")} units`],
      [
        "Products / active / batches",
        `${productCount} / ${number(summary.activeProducts)} / ${batchCount}`
      ],
      ["Low-stock products", number(summary.lowStockProducts).toLocaleString("en-IN")],
      ["Near-expiry stock value", currency(summary.nearExpiryStockValue)],
      ["Expired stock value", currency(summary.expiredStockValue)],
      ["Missing / invalid cost quantity", `${number(summary.unvaluedStockQuantity).toLocaleString("en-IN")} units`],
      ["Fallback valuation", `${currency(fallbackValue)} (${fallbackRecords.length} products)`]
    ];
    const tileGap = 8;
    const tileWidth = (width - tileGap * 3) / 4;
    summaryItems.forEach(([label, value], index) => {
      const row = Math.floor(index / 4);
      const column = index % 4;
      const x = MARGIN + column * (tileWidth + tileGap);
      const tileY = y + row * 44;
      document
        .save()
        .roundedRect(x, tileY, tileWidth, 38, 4)
        .fill("#f8fafc")
        .strokeColor(BORDER)
        .lineWidth(0.5)
        .stroke()
        .restore();
      document.font("Helvetica").fontSize(7).fillColor("#64748b");
      document.text(label, x + 7, tileY + 6, {
        width: tileWidth - 14,
        height: 11,
        lineBreak: false
      });
      document.font("Helvetica-Bold").fontSize(9).fillColor("#0f172a");
      document.text(value, x + 7, tileY + 20, {
        width: tileWidth - 14,
        height: 13,
        lineBreak: false
      });
    });
    y += 82;

    const methodology =
      "Method: remaining batches use their recorded purchase-cost snapshots. Recorded product cost is used only when no batch records exist. Missing or invalid costs are not estimated; depleted batches are excluded, and expired value remains in on-hand value while shown separately.";
    const methodologyHeight = textHeight(document, methodology, width - 16, 7.5) + 8;
    ensureRoom(methodologyHeight + 4);
    document
      .save()
      .roundedRect(MARGIN, y, width, methodologyHeight, 4)
      .fill("#f1f5f9")
      .restore();
    document.font("Helvetica").fontSize(7.5).fillColor("#475569");
    document.text(methodology, MARGIN + 8, y + 4, {
      width: width - 16,
      height: methodologyHeight - 6,
      lineGap: 1
    });
    y += methodologyHeight + 8;

    drawTable({
      title: "Product Valuation",
      columns: [
        { label: "Product Name" },
        { label: "SKU / Barcode" },
        { label: "Category" },
        { label: "Available Qty", align: "right" },
        { label: "Cost Price", align: "right" },
        { label: "Total Stock Value", align: "right" },
        { label: "Stock Status" },
        { label: "Cost Coverage" }
      ],
      weights: [132, 85, 82, 62, 79, 91, 72, 94],
      rows: products.map((product) => [
        product.name,
        [product.sku, product.barcode].filter(Boolean).join(" / "),
        product.categoryName,
        number(product.availableStockQuantity).toLocaleString("en-IN"),
        currency(product.purchaseCostPerUnit),
        currency(product.totalStockValuation),
        displayStatus(product.stockStatus),
        product.unvaluedStockQuantity > 0
          ? `Missing cost: ${number(product.unvaluedStockQuantity)} units`
          : displayStatus(product.costSource)
      ])
    });

    drawTable({
      title: "Batch-wise Valuation",
      columns: [
        { label: "Product Name" },
        { label: "SKU / Barcode" },
        { label: "Batch Number" },
        { label: "Expiry Date" },
        { label: "Remaining Qty", align: "right" },
        { label: "Purchase Cost", align: "right" },
        { label: "Batch Stock Value", align: "right" },
        { label: "Expiry Status" }
      ],
      weights: [126, 91, 82, 74, 65, 81, 93, 88],
      rows: batches.map((batch) => [
        batch.productName,
        [batch.sku, batch.barcode].filter(Boolean).join(" / "),
        batch.batchNo,
        formatDate(batch.expiryDate),
        number(batch.remainingQuantity).toLocaleString("en-IN"),
        currency(batch.purchaseCostPerUnit),
        currency(batch.batchValue),
        displayStatus(batch.status)
      ])
    });

    drawTable({
      title: "Valuation Exceptions",
      columns: [
        { label: "Exception" },
        { label: "Product Name" },
        { label: "SKU / Barcode" },
        { label: "Batch Reference" },
        { label: "Quantity", align: "right" },
        { label: "Cost Price", align: "right" },
        { label: "Recorded Value", align: "right" },
        { label: "Details" }
      ],
      weights: [120, 104, 77, 85, 55, 76, 82, 147],
      rows: getExceptionRows(report)
    });

    const pageRange = document.bufferedPageRange();
    for (let index = pageRange.start; index < pageRange.start + pageRange.count; index += 1) {
      document.switchToPage(index);
      document
        .moveTo(MARGIN, document.page.height - MARGIN - 15)
        .lineTo(document.page.width - MARGIN, document.page.height - MARGIN - 15)
        .strokeColor(BORDER)
        .lineWidth(0.5)
        .stroke();
      document.font("Helvetica").fontSize(7).fillColor("#64748b");
      document.text("SmartMart | Stock valuation report | Values reflect recorded purchase costs.", MARGIN, document.page.height - MARGIN - 10, {
        width: width * 0.78,
        lineBreak: false
      });
      document.text(`Page ${index + 1} of ${pageRange.count}`, MARGIN + width * 0.78, document.page.height - MARGIN - 10, {
        width: width * 0.22,
        align: "right",
        lineBreak: false
      });
    }

    document.end();
  });
