import assert from "node:assert/strict";
import test from "node:test";
import { generateGstReportPdf } from "../src/services/gstReportPdf.service.js";

const extractPdfText = (contents) =>
  [...contents.matchAll(/BT([\s\S]*?)ET/g)]
    .map(([, block]) =>
      [...block.matchAll(/<([0-9a-f]+)>/gi)]
        .map(([, hex]) => Buffer.from(hex, "hex").toString("latin1"))
        .join("")
    )
    .join("\n");

test("GST report PDF contains saved summaries and sale/return snapshot details", async () => {
  const report = {
    summary: {
      totalSalesAmount: 354,
      totalTaxableAmount: 300,
      netTaxableAmount: 270,
      totalCgst: 27,
      totalSgst: 27,
      totalIgst: 0,
      totalGst: 54,
      totalReturnsAmount: 40
    },
    rateSummary: [
      {
        gstRate: 18,
        taxableAmount: 270,
        cgstAmount: 27,
        sgstAmount: 27,
        igstAmount: 0,
        gstAmount: 54
      }
    ],
    transactions: [
      {
        transactionType: "sale",
        transactionDate: new Date("2026-04-15T10:00:00.000Z"),
        reference: "SALE-20260415-0001",
        saleReference: "SALE-20260415-0001",
        customerName: "Riya Customer",
        taxableAmount: 300,
        cgstAmount: 27,
        sgstAmount: 27,
        igstAmount: 0,
        taxTotal: 54,
        finalAmount: 354,
        taxBreakdown: [{ taxRate: 18, taxableAmount: 300 }]
      },
      {
        transactionType: "return",
        transactionDate: new Date("2026-04-16T10:00:00.000Z"),
        reference: "RET-20260416-0001",
        saleReference: "SALE-20260415-0001",
        customerName: "Riya Customer",
        taxableAmount: 30,
        cgstAmount: 3,
        sgstAmount: 3,
        igstAmount: 0,
        taxTotal: 6,
        finalAmount: 40,
        taxBreakdown: [{ taxRate: 18, taxableAmount: 30 }]
      }
    ],
    pagination: { page: 1 }
  };
  const pdf = await generateGstReportPdf(report, {
    dateFrom: "2026-04-01",
    dateTo: "2026-04-30",
    gstRate: 18,
    generatedAt: new Date("2026-12-14T08:00:00.000Z")
  });
  const contents = pdf.toString("latin1");
  const pdfText = extractPdfText(contents);

  assert.equal(contents.startsWith("%PDF-"), true);
  assert.match(pdfText, /SmartMart/);
  assert.match(pdfText, /From 01-04-2026 To 30-04-2026/);
  assert.match(pdfText, /Generated: 14\/12\/2026/);
  assert.match(pdfText, /18%/);
  assert.match(pdfText, /GST Summary/);
  assert.match(pdfText, /GST Rate-wise Breakdown/);
  assert.match(pdfText, /Customer-wise Summary/);
  assert.match(pdfText, /Transaction Details/);
  assert.match(pdfText, /SALE-20260415-0001/);
  assert.match(pdfText, /RET-20260416-0001/);
  assert.match(pdfText, /RETURN/);
  assert.match(pdfText, /SALE/);
  assert.match(pdfText, /Riya Customer/);
  assert.match(pdfText, /INR 354\.00/);
  assert.match(pdfText, /INR 300\.00/);
  assert.match(pdfText, /INR 54\.00/);
});

test("GST PDF prints the exact filter dates for preset and custom ranges", async () => {
  const ranges = [
    { dateFrom: "2026-12-14", dateTo: "2026-12-14" },
    { dateFrom: "2026-12-07", dateTo: "2026-12-13" },
    { dateFrom: "2026-12-01", dateTo: "2026-12-31" },
    { dateFrom: "2026-04-04", dateTo: "2026-04-24" }
  ];

  for (const range of ranges) {
    const pdf = await generateGstReportPdf(
      { summary: {}, rateSummary: [], transactions: [], pagination: {} },
      {
        ...range,
        generatedAt: new Date("2026-12-14T08:00:00.000Z")
      }
    );
    const pdfText = extractPdfText(pdf.toString("latin1"));
    const from = `${range.dateFrom.slice(8, 10)}-${range.dateFrom.slice(5, 7)}-${range.dateFrom.slice(0, 4)}`;
    const to = `${range.dateTo.slice(8, 10)}-${range.dateTo.slice(5, 7)}-${range.dateTo.slice(0, 4)}`;
    assert.match(pdfText, new RegExp(`From ${from} To ${to}`));
  }
});

test("GST PDF repeats transaction headers and page numbers for long reports", async () => {
  const transactions = Array.from({ length: 90 }, (_, index) => ({
    transactionType: index % 4 === 0 ? "return" : "sale",
    transactionDate: new Date(`2026-04-${String((index % 28) + 1).padStart(2, "0")}T10:00:00.000Z`),
    reference: `REF-${String(index + 1).padStart(5, "0")}`,
    saleReference: `SALE-${String(index + 1).padStart(5, "0")}`,
    customerName: `Customer ${index % 12}`,
    taxableAmount: 100,
    cgstAmount: 9,
    sgstAmount: 9,
    igstAmount: 0,
    taxTotal: 18,
    finalAmount: 118,
    taxBreakdown: [{ taxRate: 18, taxableAmount: 100 }]
  }));
  const pdf = await generateGstReportPdf(
    {
      summary: { totalSalesAmount: 10000, totalTaxableAmount: 9000 },
      rateSummary: [{ gstRate: 18, taxableAmount: 9000, gstAmount: 1620 }],
      transactions,
      pagination: { page: 1, totalPages: 5, total: 90 }
    },
    { dateFrom: "2026-04-01", dateTo: "2026-04-30" }
  );
  const contents = pdf.toString("latin1");
  const pdfText = extractPdfText(contents);
  const pageCount = (contents.match(/\/Type \/Page\b/g) || []).length;
  const footerPages = pdfText
    .split("\n")
    .filter((line) => /^Page \d+ of \d+$/.test(line));

  assert.ok(pageCount > 1);
  assert.ok((pdfText.match(/Invoice \/ Return Ref/g) || []).length > 1);
  assert.ok(footerPages.length > 1);
  assert.equal(footerPages.at(-1), `Page ${footerPages.length} of ${footerPages.length}`);
});
