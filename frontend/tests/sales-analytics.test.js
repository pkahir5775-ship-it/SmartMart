import test from "node:test";
import assert from "node:assert/strict";
import { createSalesReportCsv } from "../src/utils/salesReportCsv.js";

test("sales report CSV exports filtered summary, trends, top products, and categories", () => {
  const csv = createSalesReportCsv(
    {
      summary: {
        totalRevenue: 354,
        totalSales: 2,
        totalProductsSold: 3,
        averageSaleValue: 177,
        totalDiscounts: 20,
        totalTax: 54
      },
      topProducts: [
        {
          productName: "Rice",
          sku: "RICE-001",
          unitsSold: 3,
          revenue: 354
        }
      ],
      categories: [
        { categoryName: "Grocery", productsSold: 3, revenue: 354 }
      ]
    },
    [
      {
        date: "2026-04-15T00:00:00.000Z",
        revenue: 354,
        salesCount: 2,
        productsSold: 3
      }
    ]
  );

  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /"totalRevenue","354"/);
  assert.match(csv, /"2026-04-15T00:00:00\.000Z","354","2","3"/);
  assert.match(csv, /"1","Rice","RICE-001","3","354"/);
  assert.match(csv, /"Grocery","3","354"/);
});

test("sales report CSV neutralizes spreadsheet formulas and escapes quotes", () => {
  const csv = createSalesReportCsv(
    {
      summary: {},
      topProducts: [
        {
          productName: '=HYPERLINK("https://example.test","open")',
          sku: "SKU,001",
          unitsSold: 1,
          revenue: 1
        }
      ],
      categories: []
    },
    []
  );

  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.test"",""open""\)","SKU,001"/);
});
