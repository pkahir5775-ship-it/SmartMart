import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import app from "../src/app.js";
import { Category } from "../src/models/Category.js";
import { Product } from "../src/models/Product.js";
import { Sale } from "../src/models/Sale.js";
import { SalesReturn } from "../src/models/SalesReturn.js";
import { User } from "../src/models/User.js";
import {
  getCategorySales,
  getCashierSalesDetails,
  getCashierSalesReport,
  getGstReport,
  getSalesAnalyticsSummary,
  getSalesReport,
  getSalesTrends,
  getSalesTrendsAndSummary,
  getTopSellingProducts
} from "../src/services/salesAnalytics.service.js";
import { gstReportQuerySchema } from "../src/validators/salesAnalytics.validator.js";

const withAnalyticsStubs = async (callback) => {
  const originals = {
    aggregate: Sale.aggregate,
    salesReturnAggregate: SalesReturn.aggregate,
    saleFind: Sale.find,
    saleCountDocuments: Sale.countDocuments,
    userFindById: User.findById,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState"),
    jwtSecret: env.jwtSecret
  };
  const calls = [];
  const returnCalls = [];
  const detailFindCalls = [];
  const detailCountCalls = [];
  const ids = {
    Admin: new mongoose.Types.ObjectId(),
    StoreManager: new mongoose.Types.ObjectId(),
    Cashier: new mongoose.Types.ObjectId()
  };
  const outputs = {
    summary: {
      totalRevenue: 354,
      grossSales: 354,
      salesReturns: 40,
      netSales: 314,
      pendingRefundTotal: 25,
      totalSales: 2,
      totalProductsSold: 3,
      averageSaleValue: 177,
      totalDiscounts: 20,
      totalTax: 54
    },
    trends: [
      {
        date: new Date("2026-04-14T18:30:00.000Z"),
        revenue: 354,
        grossRevenue: 354,
        salesReturns: 35,
        netRevenue: 319,
        salesCount: 2,
        productsSold: 3,
        totalDiscounts: 20,
        totalTax: 54
      },
      {
        date: new Date("2026-04-15T18:30:00.000Z"),
        revenue: 0,
        grossRevenue: 0,
        salesReturns: 5,
        netRevenue: -5,
        salesCount: 0,
        productsSold: 0,
        totalDiscounts: 0,
        totalTax: 0
      }
    ],
    returnSummary: [{ salesReturns: 40, pendingRefundTotal: 25 }],
    returnTrends: [
      {
        date: new Date("2026-04-14T18:30:00.000Z"),
        salesReturns: 35,
        pendingRefundTotal: 25
      },
      {
        date: new Date("2026-04-15T18:30:00.000Z"),
        salesReturns: 5,
        pendingRefundTotal: 0
      }
    ],
    products: [
      {
        productId: new mongoose.Types.ObjectId(),
        productName: "Rice",
        sku: "RICE-001",
        unitsSold: 3,
        revenue: 354
      }
    ],
    categories: [
      {
        categoryId: new mongoose.Types.ObjectId(),
        categoryName: "Grocery",
        productsSold: 3,
        revenue: 354
      }
    ],
    cashiers: [
      {
        cashierId: new mongoose.Types.ObjectId(),
        cashierName: "Cashier One",
        cashierEmail: "cashier@example.test",
        cashierRole: "Cashier",
        transactionCount: 2,
        totalUnitsSold: 3,
        totalRevenue: 354,
        averageTransactionValue: 177
      }
    ],
    saleDetails: [
      {
        saleNumber: "SALE-20260415-0001",
        saleDate: new Date("2026-04-15T10:00:00.000Z"),
        customerName: "Walk-in Customer",
        totalAmount: 354,
        items: [{ productName: "Rice", quantity: 3 }]
      }
    ],
    gstReport: {
      summary: [
        {
          totalSalesAmount: 354,
          totalReturnsAmount: 40,
          netSalesAmount: 314,
          taxableSalesAmount: 300,
          totalTaxableAmount: 300,
          totalReturnsTaxableAmount: 30,
          nonTaxableSalesAmount: 54,
          taxableSalesCount: 2,
          nonTaxableSalesCount: 1,
          netTaxableAmount: 270,
          totalCgst: 27,
          totalSgst: 27,
          totalIgst: 0,
          totalGst: 54
        }
      ],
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
          _id: new mongoose.Types.ObjectId(),
          transactionType: "sale",
          transactionDate: new Date("2026-04-15T10:00:00.000Z"),
          reference: "SALE-20260415-0001",
          taxableAmount: 300,
          cgstAmount: 27,
          sgstAmount: 27,
          igstAmount: 0,
          taxTotal: 54,
          finalAmount: 354
        }
      ],
      pagination: [
        { page: 1, limit: 20, total: 3, totalPages: 1 }
      ]
    }
  };

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  env.jwtSecret = "test_only_jwt_secret_for_sales_analytics";
  User.findById = async (id) => {
    const role =
      Object.entries(ids).find(([, userId]) => userId.toString() === id.toString())?.[0] ||
      "Cashier";
    return { _id: id, role, name: `Analytics ${role}`, isActive: true };
  };
  Sale.aggregate = async (pipeline) => {
    calls.push(pipeline);
    if (pipeline.some((stage) => stage.$unionWith)) {
      return [outputs.gstReport];
    }
    if (
      pipeline.some(
        (stage) =>
          stage.$lookup?.from === Category.collection.name ||
          stage.$lookup?.from === Product.collection.name
      )
    ) {
      return outputs.categories;
    }
    if (JSON.stringify(pipeline).includes("$dateTrunc")) {
      return outputs.trends;
    }
    if (pipeline.some((stage) => stage.$unwind === "$items")) {
      return outputs.products;
    }
    if (pipeline.some((stage) => stage.$group?._id === "$soldBy")) {
      return outputs.cashiers;
    }
    if (pipeline.some((stage) => stage.$group?._id === null)) {
      return [outputs.summary];
    }
    return [];
  };
  Sale.find = (filter) => {
    const query = {
      projection: "",
      sort: null,
      skip: null,
      limit: null,
      select(value) {
        this.projection = value;
        return this;
      },
      sort(value) {
        this.sort = value;
        return this;
      },
      skip(value) {
        this.skip = value;
        return this;
      },
      limit(value) {
        this.limit = value;
        return this;
      },
      lean: async () => outputs.saleDetails
    };
    detailFindCalls.push({ filter, query });
    return query;
  };
  Sale.countDocuments = async (filter) => {
    detailCountCalls.push(filter);
    return 16;
  };
  SalesReturn.aggregate = async (pipeline) => {
    returnCalls.push(pipeline);
    return JSON.stringify(pipeline).includes("$dateTrunc")
      ? outputs.returnTrends
      : outputs.returnSummary;
  };

  const tokenForRole = (role) =>
    jwt.sign({ sub: ids[role].toString() }, env.jwtSecret, { expiresIn: "1h" });

  try {
    await callback({
      calls,
      returnCalls,
      detailFindCalls,
      detailCountCalls,
      tokenForRole,
      ids,
      outputs
    });
  } finally {
    Sale.aggregate = originals.aggregate;
    SalesReturn.aggregate = originals.salesReturnAggregate;
    Sale.find = originals.saleFind;
    Sale.countDocuments = originals.saleCountDocuments;
    User.findById = originals.userFindById;
    env.jwtSecret = originals.jwtSecret;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

const withHttpServer = async (callback) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await callback(`http://127.0.0.1:${server.address().port}/api/v1/sales`);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }
};

test("sales summary subtracts accepted return snapshots once and tracks pending refunds separately", async () => {
  await withAnalyticsStubs(async ({ calls, returnCalls, outputs }) => {
    const summary = await getSalesAnalyticsSummary({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30"
    });

    assert.deepEqual(summary, outputs.summary);
    assert.equal(summary.grossSales, 354);
    assert.equal(summary.salesReturns, 40);
    assert.equal(summary.netSales, 314);
    assert.equal(summary.pendingRefundTotal, 25);
    const pipeline = calls[0];
    assert.deepEqual(pipeline[0].$match, {
      status: "completed",
      saleDate: {
        $gte: new Date("2026-03-31T18:30:00.000Z"),
        $lt: new Date("2026-04-30T18:30:00.000Z")
      }
    });
    assert.equal(pipeline[1].$group.totalRevenue.$sum, "$totalAmount");
    assert.equal(pipeline[1].$group.totalSales.$sum, 1);
    assert.equal(pipeline[1].$group.totalDiscounts.$sum, "$totalDiscount");
    assert.equal(pipeline[1].$group.totalTax.$sum, "$taxTotal");
    assert.equal(pipeline[1].$group.totalProductsSold.$sum.$reduce.input.$ifNull[0], "$items");
    assert.deepEqual(pipeline[2].$project.averageSaleValue.$cond[0], {
      $gt: ["$totalSales", 0]
    });
    const returnsPipeline = returnCalls[0];
    assert.deepEqual(returnsPipeline[0].$match.returnDate, {
      $gte: new Date("2026-03-31T18:30:00.000Z"),
      $lt: new Date("2026-04-30T18:30:00.000Z")
    });
    assert.equal(returnsPipeline[1].$group.salesReturns.$sum, "$refundAmount");
    assert.equal(
      returnsPipeline[1].$group.pendingRefundTotal.$sum.$cond[1],
      "$refundAmount"
    );

    const aggregate = Sale.aggregate;
    Sale.aggregate = async () => [];
    const returnAggregate = SalesReturn.aggregate;
    SalesReturn.aggregate = async () => [];
    assert.deepEqual(await getSalesAnalyticsSummary(), {
      totalRevenue: 0,
      grossSales: 0,
      salesReturns: 0,
      netSales: 0,
      pendingRefundTotal: 0,
      totalSales: 0,
      totalProductsSold: 0,
      averageSaleValue: 0,
      totalDiscounts: 0,
      totalTax: 0
    });
    Sale.aggregate = aggregate;
    SalesReturn.aggregate = returnAggregate;
  });
});

test("daily, weekly, and monthly trends include saved return amounts in net revenue", async () => {
  await withAnalyticsStubs(async ({ calls, returnCalls, outputs }) => {
    for (const granularity of ["daily", "weekly", "monthly"]) {
      const trends = await getSalesTrends({
        dateFrom: "2026-04-01",
        dateTo: "2026-04-30",
        granularity
      });
      assert.deepEqual(
        trends,
        outputs.trends.map(({ totalDiscounts, totalTax, ...trend }) => trend)
      );
      const trunc = calls[calls.length - 1][1].$group._id.$dateTrunc;
      assert.equal(trunc.unit, granularity === "daily" ? "day" : granularity === "weekly" ? "week" : "month");
      assert.equal(trunc.date, "$saleDate");
      assert.equal(trunc.timezone, "Asia/Kolkata");
      if (granularity === "weekly") assert.equal(trunc.startOfWeek, "monday");
      assert.deepEqual(calls[calls.length - 1][0].$match, {
        status: "completed",
        saleDate: {
          $gte: new Date("2026-03-31T18:30:00.000Z"),
          $lt: new Date("2026-04-30T18:30:00.000Z")
        }
      });
      const returnTrunc =
        returnCalls[returnCalls.length - 1][1].$group._id.$dateTrunc;
      assert.equal(returnTrunc.date, "$returnDate");
      assert.equal(returnTrunc.timezone, "Asia/Kolkata");
      assert.deepEqual(returnCalls[returnCalls.length - 1][0].$match.returnDate, {
        $gte: new Date("2026-03-31T18:30:00.000Z"),
        $lt: new Date("2026-04-30T18:30:00.000Z")
      });
      assert.equal(
        returnCalls[returnCalls.length - 1][1].$group.salesReturns.$sum,
        "$refundAmount"
      );
    }
    await assert.rejects(
      getSalesTrends({ granularity: "quarterly" }),
      (error) => error.statusCode === 400
    );
  });
});

test("trend summaries match the selected end bucket and keep selected date boundaries", async () => {
  await withAnalyticsStubs(async ({ calls, returnCalls }) => {
    const cases = [
      {
        granularity: "daily",
        dateFrom: "2026-04-10",
        dateTo: "2026-04-15",
        bucketStart: "2026-04-15",
        revenue: 180
      },
      {
        granularity: "weekly",
        dateFrom: "2026-04-30",
        dateTo: "2026-05-03",
        bucketStart: "2026-04-27",
        revenue: 270
      },
      {
        granularity: "monthly",
        dateFrom: "2026-04-30",
        dateTo: "2026-05-01",
        bucketStart: "2026-05-01",
        revenue: 450
      }
    ];

    Sale.aggregate = async (pipeline) => {
      calls.push(pipeline);
      const { unit } = pipeline[1].$group._id.$dateTrunc;
      const result = cases.find(({ granularity }) =>
        granularity === "daily"
          ? unit === "day"
          : granularity === "weekly"
            ? unit === "week"
            : unit === "month"
      );
      return [{
        date: new Date(`${result.bucketStart}T00:00:00.000+05:30`),
        revenue: result.revenue,
        salesCount: 3,
        productsSold: 5,
        totalDiscounts: 30,
        totalTax: 45
      }];
    };
    SalesReturn.aggregate = async (pipeline) => {
      returnCalls.push(pipeline);
      const { unit } = pipeline[1].$group._id.$dateTrunc;
      const result = cases.find(({ granularity }) =>
        granularity === "daily"
          ? unit === "day"
          : granularity === "weekly"
            ? unit === "week"
            : unit === "month"
      );
      return [{
        date: new Date(`${result.bucketStart}T00:00:00.000+05:30`),
        salesReturns: 12,
        pendingRefundTotal: 4
      }];
    };

    for (const {
      granularity,
      dateFrom,
      dateTo,
      revenue
    } of cases) {
      const { trends, summary } = await getSalesTrendsAndSummary({
        dateFrom,
        dateTo,
        granularity
      });

      assert.equal(trends.length, 1);
      assert.deepEqual(summary, {
        totalRevenue: revenue,
        grossSales: revenue,
        salesReturns: 12,
        netSales: revenue - 12,
        pendingRefundTotal: 4,
        totalSales: 3,
        totalProductsSold: 5,
        averageSaleValue: Math.round((revenue / 3) * 100) / 100,
        totalDiscounts: 30,
        totalTax: 45
      });

      const expectedStart = new Date(`${dateFrom}T00:00:00.000+05:30`);
      const expectedEnd = new Date(`${dateTo}T00:00:00.000+05:30`);
      expectedEnd.setUTCDate(expectedEnd.getUTCDate() + 1);
      const salesMatch = calls[calls.length - 1][0].$match.saleDate;
      assert.deepEqual(salesMatch, {
        $gte: expectedStart,
        $lt: expectedEnd
      });
      assert.deepEqual(returnCalls[returnCalls.length - 1][0].$match.returnDate, {
        $gte: expectedStart,
        $lt: expectedEnd
      });
    }

    Sale.aggregate = async (pipeline) => {
      calls.push(pipeline);
      return [{
        date: new Date("2026-04-13T18:30:00.000Z"),
        revenue: 90,
        salesCount: 1,
        productsSold: 1,
        totalDiscounts: 2,
        totalTax: 10
      }];
    };
    SalesReturn.aggregate = async (pipeline) => {
      returnCalls.push(pipeline);
      return [];
    };
    const emptyEndBucket = await getSalesTrendsAndSummary({
      dateFrom: "2026-04-10",
      dateTo: "2026-04-15",
      granularity: "daily"
    });
    assert.equal(emptyEndBucket.trends.length, 1);
    assert.deepEqual(emptyEndBucket.summary, {
      totalRevenue: 0,
      grossSales: 0,
      salesReturns: 0,
      netSales: 0,
      pendingRefundTotal: 0,
      totalSales: 0,
      totalProductsSold: 0,
      averageSaleValue: 0,
      totalDiscounts: 0,
      totalTax: 0
    });
  });
});

test("top products rank saved product snapshots by units sold and limit results to ten", async () => {
  await withAnalyticsStubs(async ({ calls, outputs }) => {
    const products = await getTopSellingProducts({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30",
      limit: 10
    });
    assert.deepEqual(products, outputs.products);
    const pipeline = calls[0];
    assert.equal(pipeline[2].$group.unitsSold.$sum, "$items.quantity");
    assert.equal(pipeline[2].$group.revenue.$sum, "$items.lineTotal");
    assert.deepEqual(pipeline[4].$sort, {
      unitsSold: -1,
      revenue: -1,
      productName: 1
    });
    assert.deepEqual(pipeline[5], { $limit: 10 });
  });
});

test("category analytics uses current product/category references and preserves unavailable category sales", async () => {
  await withAnalyticsStubs(async ({ calls, outputs }) => {
    const categories = await getCategorySales({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30"
    });
    assert.deepEqual(categories, outputs.categories);
    const pipeline = calls[0];
    assert.deepEqual(pipeline[0].$match.status, "completed");
    assert.equal(pipeline[2].$lookup.from, Product.collection.name);
    assert.equal(pipeline[2].$lookup.localField, "items.productId");
    assert.equal(pipeline[4].$lookup.from, Category.collection.name);
    assert.equal(pipeline[3].$unwind.preserveNullAndEmptyArrays, true);
    assert.equal(pipeline[6].$group.productsSold.$sum, "$items.quantity");
    assert.equal(pipeline[6].$group.revenue.$sum, "$items.lineTotal");
    assert.equal(
      pipeline[6].$group.categoryName.$first.$ifNull[1],
      "Uncategorized / unavailable"
    );
  });
});

test("report returns same filtered summary, top products, and categories", async () => {
  await withAnalyticsStubs(async ({ outputs }) => {
    const report = await getSalesReport({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30",
      limit: 10
    });
    assert.deepEqual(report, {
      summary: outputs.summary,
      topProducts: outputs.products,
      categories: outputs.categories
    });
  });
});

test("GST report uses stored sale and return tax snapshots with date, rate, and pagination filters", async () => {
  await withAnalyticsStubs(async ({ calls, outputs }) => {
    const report = await getGstReport({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30",
      gstRate: 18,
      page: 2,
      limit: 10
    });

    assert.deepEqual(report.summary, outputs.gstReport.summary[0]);
    assert.deepEqual(report.rateSummary, outputs.gstReport.rateSummary);
    assert.deepEqual(report.transactions, outputs.gstReport.transactions);
    assert.deepEqual(report.pagination, outputs.gstReport.pagination[0]);

    const pipeline = calls[0];
    assert.deepEqual(pipeline[0].$match.saleDate, {
      $gte: new Date("2026-03-31T18:30:00.000Z"),
      $lt: new Date("2026-04-30T18:30:00.000Z")
    });
    assert.deepEqual(pipeline[0].$match.taxBreakdown, {
      $elemMatch: { taxRate: 18 }
    });
    assert.equal(pipeline[1].$project.finalAmount, "$totalAmount");
    assert.equal(pipeline[1].$project.customerName, "$customerName");
    assert.equal(pipeline[1].$project.taxBreakdown, "$taxBreakdown");
    const union = pipeline[2].$unionWith;
    assert.equal(union.coll, SalesReturn.collection.name);
    assert.deepEqual(union.pipeline[1].$lookup, {
      from: Sale.collection.name,
      localField: "saleId",
      foreignField: "_id",
      as: "sale"
    });
    assert.deepEqual(union.pipeline[0].$match.returnDate, {
      $gte: new Date("2026-03-31T18:30:00.000Z"),
      $lt: new Date("2026-04-30T18:30:00.000Z")
    });
    assert.equal(union.pipeline[2].$project.finalAmount, "$refundAmount");
    assert.equal(union.pipeline[2].$project.saleReference, "$saleNumber");
    assert.deepEqual(union.pipeline[2].$project.customerName, {
      $ifNull: [{ $arrayElemAt: ["$sale.customerName", 0] }, ""]
    });
    assert.deepEqual(union.pipeline[0].$match.items, {
      $elemMatch: { taxRate: 18 }
    });
    assert.equal(pipeline[4].$match["taxBreakdown.taxRate"], 18);
    assert.equal(pipeline[5].$group.finalAmount.$first, "$finalAmount");
    assert.equal(pipeline[6].$project.finalAmount, 1);
    const facet = pipeline[pipeline.length - 1].$facet;
    assert.ok(facet.summary);
    assert.ok(facet.rateSummary);
    assert.deepEqual(facet.transactions.slice(-3), [
      { $skip: 10 },
      { $limit: 10 },
      {
        $project: {
          _id: 1,
          transactionType: 1,
          transactionDate: 1,
          reference: 1,
          saleReference: 1,
          customerName: 1,
          subtotalAmount: { $round: ["$subtotalAmount", 2] },
          discountAmount: { $round: ["$discountAmount", 2] },
          finalAmount: { $round: ["$finalAmount", 2] },
          taxableAmount: { $round: ["$taxableAmount", 2] },
          cgstAmount: { $round: ["$cgstAmount", 2] },
          sgstAmount: { $round: ["$sgstAmount", 2] },
          igstAmount: { $round: ["$igstAmount", 2] },
          taxTotal: { $round: ["$taxTotal", 2] },
          taxBreakdown: 1
        }
      }
    ]);
  });
});

test("GST report validation accepts supported rates and rejects invalid ranges or rates", () => {
  assert.equal(
    gstReportQuerySchema.safeParse({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30",
      gstRate: "18",
      page: "2",
      limit: "10"
    }).success,
    true
  );
  assert.equal(
    gstReportQuerySchema.safeParse({
      dateFrom: "2026-04-30",
      dateTo: "2026-04-01"
    }).success,
    false
  );
  assert.equal(gstReportQuerySchema.safeParse({ gstRate: "7" }).success, false);
});

test("cashier report groups completed saved sale totals by POS staff and date range", async () => {
  await withAnalyticsStubs(async ({ calls, outputs }) => {
    const report = await getCashierSalesReport({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30"
    });

    assert.deepEqual(report, outputs.cashiers);
    const pipeline = calls[0];
    assert.deepEqual(pipeline[0].$match, {
      status: "completed",
      saleDate: {
        $gte: new Date("2026-03-31T18:30:00.000Z"),
        $lt: new Date("2026-04-30T18:30:00.000Z")
      }
    });
    assert.equal(pipeline[1].$group._id, "$soldBy");
    assert.equal(pipeline[1].$group.totalRevenue.$sum, "$totalAmount");
    assert.equal(pipeline[1].$group.transactionCount.$sum, 1);
    assert.equal(pipeline[2].$lookup.from, User.collection.name);
  });
});

test("cashier sales details are paginated by cashier and filtered completed sale snapshots", async () => {
  await withAnalyticsStubs(async ({ detailFindCalls, detailCountCalls, ids, outputs }) => {
    const result = await getCashierSalesDetails({
      cashierId: ids.Cashier.toString(),
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30",
      page: 2,
      limit: 10
    });

    assert.equal(result.cashier.cashierRole, "Cashier");
    assert.deepEqual(result.sales, outputs.saleDetails);
    assert.deepEqual(result.pagination, {
      page: 2,
      limit: 10,
      totalSales: 16,
      totalPages: 2
    });
    const [{ filter, query }] = detailFindCalls;
    assert.deepEqual(filter, {
      status: "completed",
      saleDate: {
        $gte: new Date("2026-03-31T18:30:00.000Z"),
        $lt: new Date("2026-04-30T18:30:00.000Z")
      },
      soldBy: ids.Cashier.toString()
    });
    assert.equal(query.skip, 10);
    assert.equal(query.limit, 10);
    assert.equal(query.sort.saleDate, -1);
    assert.deepEqual(detailCountCalls, [filter]);
  });
});

test("analytics APIs preserve manager access while cashier reports are Admin-only", async () => {
  await withAnalyticsStubs(async ({ tokenForRole, ids }) => {
    await withHttpServer(async (baseUrl) => {
      const adminHeaders = { Authorization: `Bearer ${tokenForRole("Admin")}` };
      const managerHeaders = { Authorization: `Bearer ${tokenForRole("StoreManager")}` };
      const cashierHeaders = { Authorization: `Bearer ${tokenForRole("Cashier")}` };

      const cashierReportResponse = await fetch(
        `${baseUrl}/analytics/cashiers?dateFrom=2026-04-01&dateTo=2026-04-30`,
        { headers: adminHeaders }
      );
      assert.equal(cashierReportResponse.status, 200);
      assert.equal((await cashierReportResponse.json()).data.cashiers[0].totalRevenue, 354);

      const cashierDetailsResponse = await fetch(
        `${baseUrl}/analytics/cashiers/${ids.Cashier}?dateFrom=2026-04-01&page=2&limit=10`,
        { headers: adminHeaders }
      );
      assert.equal(cashierDetailsResponse.status, 200);
      assert.equal((await cashierDetailsResponse.json()).data.pagination.page, 2);

      const summaryResponse = await fetch(
        `${baseUrl}/analytics?dateFrom=2026-04-01&dateTo=2026-04-30`,
        { headers: adminHeaders }
      );
      assert.equal(summaryResponse.status, 200);
      assert.equal((await summaryResponse.json()).data.summary.totalRevenue, 354);

      const trendSummaryResponse = await fetch(
        `${baseUrl}/analytics/trends?granularity=daily&dateFrom=2026-04-01&dateTo=2026-04-15`,
        { headers: adminHeaders }
      );
      assert.equal(trendSummaryResponse.status, 200);
      const trendSummary = (await trendSummaryResponse.json()).data.summary;
      assert.equal(trendSummary.totalRevenue, 354);
      assert.equal(trendSummary.averageSaleValue, 177);
      assert.equal(trendSummary.totalDiscounts, 20);
      assert.equal(trendSummary.totalTax, 54);

      for (const endpoint of [
        "/analytics/trends?granularity=weekly&dateFrom=2026-04-01&dateTo=2026-04-30",
        "/analytics/top-products?limit=10",
        "/analytics/categories",
        "/analytics/report?limit=10",
        "/analytics/gst-report?dateFrom=2026-04-01&dateTo=2026-04-30&gstRate=18"
      ]) {
        const response = await fetch(`${baseUrl}${endpoint}`, {
          headers: managerHeaders
        });
        assert.equal(response.status, 200, endpoint);
      }

      const gstPdfResponse = await fetch(
        `${baseUrl}/analytics/gst-report/pdf?dateFrom=2026-04-01&dateTo=2026-04-30&gstRate=18`,
        { headers: managerHeaders }
      );
      assert.equal(gstPdfResponse.status, 200);
      assert.equal(gstPdfResponse.headers.get("content-type"), "application/pdf");
      assert.match(
        gstPdfResponse.headers.get("content-disposition"),
        /SmartMart-GST-Report-2026-04-01-to-2026-04-30-rate-18-page-1\.pdf/
      );
      assert.equal(
        Buffer.from(await gstPdfResponse.arrayBuffer())
          .toString("latin1")
          .startsWith("%PDF-"),
        true
      );
      const gstPdfAdminResponse = await fetch(
        `${baseUrl}/analytics/gst-report/pdf`,
        { headers: adminHeaders }
      );
      assert.equal(gstPdfAdminResponse.status, 200);
      await gstPdfAdminResponse.arrayBuffer();

      assert.equal(
        (
          await fetch(`${baseUrl}/analytics`, {
            headers: cashierHeaders
          })
        ).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/analytics/gst-report`, {
            headers: cashierHeaders
          })
        ).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/analytics/gst-report/pdf`, {
            headers: cashierHeaders
          })
        ).status,
        403
      );
      for (const roleHeaders of [managerHeaders, cashierHeaders]) {
        assert.equal(
          (
            await fetch(`${baseUrl}/analytics/cashiers`, {
              headers: roleHeaders
            })
          ).status,
          403
        );
        assert.equal(
          (
            await fetch(`${baseUrl}/analytics/cashiers/${ids.Cashier}`, {
              headers: roleHeaders
            })
          ).status,
          403
        );
      }
      assert.equal(
        (
          await fetch(`${baseUrl}/analytics/cashiers/not-an-id`, {
            headers: adminHeaders
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(
            `${baseUrl}/analytics/cashiers?dateFrom=2026-04-30&dateTo=2026-04-01`,
            { headers: adminHeaders }
          )
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(
            `${baseUrl}/analytics/cashiers/${ids.Cashier}?page=0`,
            { headers: adminHeaders }
          )
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/analytics?dateFrom=2026-04-30&dateTo=2026-04-01`, {
            headers: adminHeaders
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/analytics?dateFrom=2026-02-30`, {
            headers: adminHeaders
          })
        ).status,
        400
      );
      assert.equal((await fetch(`${baseUrl}/analytics`)).status, 401);
    });
  });
});
