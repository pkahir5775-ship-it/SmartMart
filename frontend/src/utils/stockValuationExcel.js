import ExcelJS from "exceljs";

const CURRENCY_FORMAT = '"INR" #,##0.00;[Red]-"INR" #,##0.00';
const QUANTITY_FORMAT = "#,##0.##";
const HEADER_FILL = "FF17365D";
const SECTION_FILL = "FFDCE6F1";
const BORDER_COLOR = "FFCBD5E1";
const ALT_ROW_FILL = "FFF5F8FC";

const numeric = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const safeText = (value) => {
  const text = String(value ?? "");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
};

const parseDate = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const asOfDate = (value) => {
  const parsed = parseDate(value);
  if (!parsed) return null;
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
};

const prettyStatus = (value) =>
  String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const costSourceLabel = (value) => {
  if (value === "batch_snapshots") return "Batch purchase cost";
  if (value === "product_cost") return "Product cost fallback";
  return "Missing / invalid";
};

const activeFiltersLabel = (filters = {}) => {
  const active = [];
  if (filters.search) active.push(`Product search: ${filters.search}`);
  if (filters.categoryId) {
    active.push(`Category: ${filters.categoryName || filters.categoryId}`);
  }
  if (filters.productId) {
    active.push(`Product: ${filters.productLabel || filters.productId}`);
  }
  if (filters.stockStatus && filters.stockStatus !== "all") {
    active.push(`Stock status: ${prettyStatus(filters.stockStatus)}`);
  }
  if (filters.batchStatus && filters.batchStatus !== "all") {
    active.push(`Batch status: ${prettyStatus(filters.batchStatus)}`);
  }
  return active.length ? active.join(" | ") : "No active filters";
};

const styleTitle = (worksheet, range, title) => {
  worksheet.mergeCells(range);
  const cell = worksheet.getCell(range.split(":")[0]);
  cell.value = title;
  cell.font = {
    name: "Aptos Display",
    size: 18,
    bold: true,
    color: { argb: "FFFFFFFF" }
  };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: HEADER_FILL }
  };
  cell.alignment = { vertical: "middle", horizontal: "left" };
  worksheet.getRow(cell.row).height = 34;
};

const styleSection = (worksheet, rowNumber, lastColumn, label) => {
  worksheet.mergeCells(rowNumber, 1, rowNumber, lastColumn);
  const row = worksheet.getRow(rowNumber);
  row.getCell(1).value = label;
  row.height = 23;
  for (let column = 1; column <= lastColumn; column += 1) {
    const cell = row.getCell(column);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: SECTION_FILL }
    };
    cell.font = { bold: true, color: { argb: "FF17365D" } };
    cell.alignment = { vertical: "middle" };
  }
};

const styleHeader = (row) => {
  row.height = 32;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL }
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: true
    };
    cell.border = {
      top: { style: "thin", color: { argb: BORDER_COLOR } },
      bottom: { style: "thin", color: { argb: BORDER_COLOR } }
    };
  });
};

const styleDataRows = (worksheet, firstRow, lastRow) => {
  for (let rowNumber = firstRow; rowNumber <= lastRow; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    row.height = 22;
    row.eachCell((cell) => {
      cell.font = { name: "Aptos", size: 10, color: { argb: "FF1F2937" } };
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = {
        bottom: { style: "hair", color: { argb: BORDER_COLOR } }
      };
      if ((rowNumber - firstRow) % 2 === 1) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: ALT_ROW_FILL }
        };
      }
    });
  }
};

const addSheetMetadata = (worksheet, report, lastColumn) => {
  const metadata = [
    ["As of date", asOfDate(report.generatedAt), "dd-mm-yyyy"],
    ["Generated", parseDate(report.generatedAt), "dd-mm-yyyy hh:mm"],
    ["Active filters", safeText(activeFiltersLabel(report.filters)), null]
  ];
  metadata.forEach(([label, value, numberFormat], index) => {
    const rowNumber = index + 2;
    const labelCell = worksheet.getCell(rowNumber, 1);
    labelCell.value = label;
    labelCell.font = { bold: true, color: { argb: "FF475569" } };
    const valueCell = worksheet.getCell(rowNumber, 2);
    valueCell.value = value;
    if (numberFormat) valueCell.numFmt = numberFormat;
    if (lastColumn > 2) worksheet.mergeCells(rowNumber, 2, rowNumber, lastColumn);
    valueCell.alignment = { vertical: "middle", wrapText: true };
    worksheet.getRow(rowNumber).height = index === 2 ? 30 : 20;
  });
};

const addDataSheetLayout = (worksheet, report, lastColumn, title, sectionTitle) => {
  styleTitle(worksheet, `A1:${String.fromCharCode(64 + lastColumn)}1`, title);
  addSheetMetadata(worksheet, report, lastColumn);
  styleSection(worksheet, 5, lastColumn, sectionTitle);
  worksheet.views = [{ state: "frozen", ySplit: 6 }];
  worksheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: worksheet.PAPER_SIZE_A4
  };
  worksheet.properties.pageSetUpPr = { fitToPage: true, autoPageBreaks: false };
  worksheet.printTitlesRow = "6:6";
};

const applyDataSheetFilters = (worksheet, lastColumn, headerRow = 6) => {
  const endColumn = String.fromCharCode(64 + lastColumn);
  worksheet.autoFilter = `A${headerRow}:${endColumn}${Math.max(
    worksheet.rowCount,
    headerRow
  )}`;
};

const currencyCell = (value) => (value == null ? null : numeric(value));

const getExportCounts = (report) => ({
  productCount: numeric(
    report.summary?.totalProducts ?? report.pagination?.products?.total ?? report.products?.length
  ),
  batchCount: numeric(
    report.pagination?.batches?.total ?? report.batches?.length
  )
});

const getFallbackRecords = (products) =>
  products.filter(
    (product) =>
      product.costSource === "product_cost" &&
      numeric(product.availableStockQuantity) > 0
  );

const createExceptionRows = (report) => {
  const rows = [];
  const products = report.products || [];
  const batches = report.batches || [];

  batches
    .filter((batch) => batch.costMissing)
    .forEach((batch) => {
      rows.push([
        "Missing / invalid purchase cost",
        safeText(batch.productName),
        safeText(batch.sku || batch.barcode),
        safeText(batch.batchNo),
        numeric(batch.remainingQuantity),
        null,
        null,
        "No usable batch purchase cost is recorded; value is excluded from the known total."
      ]);
    });

  getFallbackRecords(products).forEach((product) => {
    rows.push([
      "Fallback valuation",
      safeText(product.name),
      safeText(product.sku || product.barcode),
      "No batch records",
      numeric(product.availableStockQuantity),
      currencyCell(product.purchaseCostPerUnit),
      numeric(product.totalStockValuation),
      "Recorded product cost used because this product has no batch records."
    ]);
  });

  products
    .filter(
      (product) =>
        numeric(product.unvaluedStockQuantity) > 0 &&
        product.quantitySource === "product_total_stock"
    )
    .forEach((product) => {
      rows.push([
        "Unvalued stock quantity",
        safeText(product.name),
        safeText(product.sku || product.barcode),
        "No batch records",
        numeric(product.unvaluedStockQuantity),
        null,
        null,
        "No usable product cost is recorded; quantity is not estimated."
      ]);
    });

  return rows;
};

export const createStockValuationWorkbook = async (report) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SmartMart";
  workbook.subject = "Stock valuation report";
  workbook.title = "SMARTMART - STOCK VALUATION REPORT";
  workbook.created = parseDate(report.generatedAt) || new Date();
  workbook.modified = workbook.created;
  workbook.views = [{ x: 0, y: 0, width: 18000, height: 9000, firstSheet: 0, activeTab: 0 }];

  const summary = report.summary || {};
  const products = report.products || [];
  const batches = report.batches || [];
  const fallbackRecords = getFallbackRecords(products);
  const fallbackValue = fallbackRecords.reduce(
    (total, product) => total + numeric(product.totalStockValuation),
    0
  );
  const { productCount, batchCount } = getExportCounts(report);

  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [
    { width: 34 },
    { width: 23 },
    { width: 15 },
    { width: 72 }
  ];
  styleTitle(summarySheet, "A1:D1", "SMARTMART - STOCK VALUATION REPORT");
  addSheetMetadata(summarySheet, report, 4);
  styleSection(summarySheet, 6, 4, "Executive Summary");
  const summaryHeaders = ["Measure", "Value", "Unit", "Notes"];
  summarySheet.addRow(summaryHeaders);
  styleHeader(summarySheet.getRow(7));

  const summaryRows = [
    [
      "Total known stock value",
      numeric(summary.totalStockValuation),
      "INR",
      "Known purchase-cost value only; unvalued stock is excluded."
    ],
    [
      "Total stock quantity",
      numeric(summary.totalStockQuantity),
      "units",
      "Includes remaining expired stock; depleted batches are excluded."
    ],
    ["Product count", productCount, "products", "Products matching the active report filters."],
    ["Batch count", batchCount, "batches", "Batches matching the active report filters."],
    [
      "Active product count",
      numeric(summary.activeProducts),
      "products",
      "Active products within the selected report scope."
    ],
    [
      "Low-stock product count",
      numeric(summary.lowStockProducts),
      "products",
      "Uses each product's existing stock threshold."
    ],
    [
      "Near-expiry stock value",
      numeric(summary.nearExpiryStockValue),
      "INR",
      `Uses the configured ${report.expiryAlertDays || 30}-day alert window.`
    ],
    [
      "Expired stock value",
      numeric(summary.expiredStockValue),
      "INR",
      "Reported separately and included in total on-hand valuation."
    ],
    [
      "Missing / invalid cost quantity",
      numeric(summary.unvaluedStockQuantity),
      "units",
      "No cost is estimated; these units are excluded from known stock value."
    ],
    [
      "Fallback valuation value",
      fallbackValue,
      "INR",
      "Uses recorded product cost only when no batch records exist."
    ],
    [
      "Fallback valuation records",
      fallbackRecords.length,
      "products",
      "See the Exceptions sheet for affected products."
    ]
  ];

  summaryRows.forEach((values) => {
    summarySheet.addRow(values.map((value) => (typeof value === "string" ? safeText(value) : value)));
  });
  styleDataRows(summarySheet, 8, summarySheet.rowCount);
  [9, 16].forEach((row) => {
    summarySheet.getCell(row, 2).numFmt = QUANTITY_FORMAT;
  });
  [8, 14, 15, 17].forEach((row) => {
    summarySheet.getCell(row, 2).numFmt = CURRENCY_FORMAT;
  });
  [10, 11, 12, 13, 18].forEach((row) => {
    summarySheet.getCell(row, 2).numFmt = "#,##0";
  });
  summarySheet.getCell("B8").font = { bold: true, color: { argb: "FF17365D" } };
  summarySheet.getCell("B17").font = { bold: true, color: { argb: "FF17365D" } };
  summarySheet.views = [{ state: "frozen", ySplit: 7 }];
  summarySheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    paperSize: summarySheet.PAPER_SIZE_A4
  };
  summarySheet.properties.pageSetUpPr = { fitToPage: true, autoPageBreaks: false };
  summarySheet.printArea = `A1:D${summarySheet.rowCount}`;

  const productSheet = workbook.addWorksheet("Product Valuation");
  productSheet.columns = [
    { width: 30 },
    { width: 18 },
    { width: 20 },
    { width: 23 },
    { width: 19 },
    { width: 21 },
    { width: 22 },
    { width: 18 },
    { width: 20 }
  ];
  addDataSheetLayout(
    productSheet,
    report,
    9,
    "Product-wise Stock Valuation",
    "Product Valuation Details"
  );
  productSheet.addRow([
    "Product Name",
    "SKU",
    "Barcode",
    "Category",
    "Available Quantity",
    "Cost Price",
    "Total Stock Value",
    "Cost Source",
    "Unvalued Quantity"
  ]);
  styleHeader(productSheet.getRow(6));
  products.forEach((product) => {
    productSheet.addRow([
      safeText(product.name),
      safeText(product.sku),
      safeText(product.barcode),
      safeText(product.categoryName),
      numeric(product.availableStockQuantity),
      currencyCell(product.purchaseCostPerUnit),
      numeric(product.totalStockValuation),
      safeText(costSourceLabel(product.costSource)),
      numeric(product.unvaluedStockQuantity)
    ]);
  });
  styleDataRows(productSheet, 7, productSheet.rowCount);
  for (let row = 7; row <= productSheet.rowCount; row += 1) {
    productSheet.getCell(row, 5).numFmt = QUANTITY_FORMAT;
    [6, 7].forEach((column) => {
      productSheet.getCell(row, column).numFmt = CURRENCY_FORMAT;
    });
    productSheet.getCell(row, 9).numFmt = QUANTITY_FORMAT;
  }
  applyDataSheetFilters(productSheet, 9);
  productSheet.printArea = `A1:I${productSheet.rowCount}`;

  const batchSheet = workbook.addWorksheet("Batch Details");
  batchSheet.columns = [
    { width: 29 },
    { width: 18 },
    { width: 20 },
    { width: 23 },
    { width: 20 },
    { width: 17 },
    { width: 21 },
    { width: 21 },
    { width: 21 },
    { width: 18 }
  ];
  addDataSheetLayout(
    batchSheet,
    report,
    10,
    "Batch-wise Stock Valuation",
    "Batch Valuation Details"
  );
  batchSheet.addRow([
    "Product Name",
    "SKU",
    "Barcode",
    "Category",
    "Batch Number",
    "Expiry Date",
    "Remaining Quantity",
    "Purchase Cost",
    "Batch Stock Value",
    "Expiry Status"
  ]);
  styleHeader(batchSheet.getRow(6));
  batches.forEach((batch) => {
    batchSheet.addRow([
      safeText(batch.productName),
      safeText(batch.sku),
      safeText(batch.barcode),
      safeText(batch.categoryName),
      safeText(batch.batchNo),
      parseDate(batch.expiryDate),
      numeric(batch.remainingQuantity),
      currencyCell(batch.purchaseCostPerUnit),
      currencyCell(batch.batchValue),
      safeText(prettyStatus(batch.status))
    ]);
  });
  styleDataRows(batchSheet, 7, batchSheet.rowCount);
  for (let row = 7; row <= batchSheet.rowCount; row += 1) {
    batchSheet.getCell(row, 6).numFmt = "dd-mm-yyyy";
    batchSheet.getCell(row, 7).numFmt = QUANTITY_FORMAT;
    [8, 9].forEach((column) => {
      batchSheet.getCell(row, column).numFmt = CURRENCY_FORMAT;
    });
    const batch = batches[row - 7];
    if (batch.costMissing) {
      batchSheet.getCell(row, 8).note =
        "Missing or invalid purchase cost; batch value is not estimated.";
    }
  }
  applyDataSheetFilters(batchSheet, 10);
  batchSheet.printArea = `A1:J${batchSheet.rowCount}`;

  const exceptionsSheet = workbook.addWorksheet("Exceptions");
  exceptionsSheet.columns = [
    { width: 30 },
    { width: 29 },
    { width: 20 },
    { width: 22 },
    { width: 17 },
    { width: 19 },
    { width: 21 },
    { width: 78 }
  ];
  addDataSheetLayout(
    exceptionsSheet,
    report,
    8,
    "Stock Valuation Exceptions",
    "Cost Coverage and Fallback Records"
  );
  exceptionsSheet.addRow([
    "Exception",
    "Product Name",
    "SKU / Barcode",
    "Batch Reference",
    "Quantity",
    "Cost Price",
    "Recorded Value",
    "Details"
  ]);
  styleHeader(exceptionsSheet.getRow(6));
  const exceptionRows = createExceptionRows(report);
  (exceptionRows.length
    ? exceptionRows
    : [["No valuation exceptions", "", "", "", 0, null, null, "All reported stock has usable cost coverage."]]
  ).forEach((row) => exceptionsSheet.addRow(row));
  styleDataRows(exceptionsSheet, 7, exceptionsSheet.rowCount);
  for (let row = 7; row <= exceptionsSheet.rowCount; row += 1) {
    exceptionsSheet.getCell(row, 5).numFmt = QUANTITY_FORMAT;
    [6, 7].forEach((column) => {
      exceptionsSheet.getCell(row, column).numFmt = CURRENCY_FORMAT;
    });
  }
  applyDataSheetFilters(exceptionsSheet, 8);
  exceptionsSheet.printArea = `A1:H${exceptionsSheet.rowCount}`;

  return workbook.xlsx.writeBuffer();
};
