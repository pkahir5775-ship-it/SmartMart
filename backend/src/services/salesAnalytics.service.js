import mongoose from "mongoose";
import { SALE_STATUS } from "../constants/sales.js";
import { Category } from "../models/Category.js";
import { Product } from "../models/Product.js";
import { Sale } from "../models/Sale.js";
import { SalesReturn } from "../models/SalesReturn.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const INDIA_TIMEZONE = "Asia/Kolkata";
const INDIA_UTC_OFFSET = "+05:30";

const startOfIndiaBusinessDay = (date) =>
  new Date(`${date}T00:00:00.000${INDIA_UTC_OFFSET}`);

const makeSaleMatch = ({ dateFrom = "", dateTo = "" } = {}) => {
  const match = { status: SALE_STATUS.COMPLETED };
  if (dateFrom || dateTo) {
    match.saleDate = {};
    if (dateFrom) {
      match.saleDate.$gte = startOfIndiaBusinessDay(dateFrom);
    }
    if (dateTo) {
      const exclusiveEnd = startOfIndiaBusinessDay(dateTo);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      match.saleDate.$lt = exclusiveEnd;
    }
  }
  return match;
};

const makeReturnMatch = ({ dateFrom = "", dateTo = "" } = {}) => {
  const match = {};
  if (dateFrom || dateTo) {
    match.returnDate = {};
    if (dateFrom) {
      match.returnDate.$gte = startOfIndiaBusinessDay(dateFrom);
    }
    if (dateTo) {
      const exclusiveEnd = startOfIndiaBusinessDay(dateTo);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      match.returnDate.$lt = exclusiveEnd;
    }
  }
  return match;
};

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const totalUnitsExpression = {
  $reduce: {
    input: { $ifNull: ["$items", []] },
    initialValue: 0,
    in: { $add: ["$$value", { $ifNull: ["$$this.quantity", 0] }] }
  }
};

const gstReportPipeline = ({
  dateFrom = "",
  dateTo = "",
  gstRate = "",
  page = 1,
  limit = 20
}) => {
  const saleMatch = makeSaleMatch({ dateFrom, dateTo });
  const returnMatch = makeReturnMatch({ dateFrom, dateTo });
  const hasRateFilter = gstRate !== "";
  if (hasRateFilter) {
    saleMatch.taxBreakdown = { $elemMatch: { taxRate: gstRate } };
    returnMatch.items = { $elemMatch: { taxRate: gstRate } };
  }

  const offset = (page - 1) * limit;
  const pipeline = [
    { $match: saleMatch },
    {
      $project: {
        _id: 0,
        transactionId: "$_id",
        transactionType: { $literal: "sale" },
        transactionDate: "$saleDate",
        reference: "$saleNumber",
        saleReference: "$saleNumber",
        customerName: "$customerName",
        subtotalAmount: "$subtotal",
        discountAmount: "$totalDiscount",
        finalAmount: "$totalAmount",
        taxBreakdown: "$taxBreakdown"
      }
    },
    {
      $unionWith: {
        coll: SalesReturn.collection.name,
        pipeline: [
          { $match: returnMatch },
          {
            $lookup: {
              from: Sale.collection.name,
              localField: "saleId",
              foreignField: "_id",
              as: "sale"
            }
          },
          {
            $project: {
              _id: 0,
              transactionId: "$_id",
              transactionType: { $literal: "return" },
              transactionDate: "$returnDate",
              reference: "$returnNumber",
              saleReference: "$saleNumber",
              customerName: {
                $ifNull: [{ $arrayElemAt: ["$sale.customerName", 0] }, ""]
              },
              subtotalAmount: "$subtotalAmount",
              discountAmount: "$discountAmount",
              finalAmount: "$refundAmount",
              taxBreakdown: {
                $map: {
                  input: "$items",
                  as: "item",
                  in: {
                    taxRate: "$$item.taxRate",
                    taxableAmount: "$$item.taxableAmount",
                    taxBreakdown: "$$item.taxBreakdown"
                  }
                }
              }
            }
          }
        ]
      }
    },
    {
      $unwind: {
        path: "$taxBreakdown",
        preserveNullAndEmptyArrays: true
      }
    },
    ...(hasRateFilter
      ? [{ $match: { "taxBreakdown.taxRate": gstRate } }]
      : []),
    {
      $group: {
        _id: "$transactionId",
        transactionType: { $first: "$transactionType" },
        transactionDate: { $first: "$transactionDate" },
        reference: { $first: "$reference" },
        saleReference: { $first: "$saleReference" },
        customerName: { $first: "$customerName" },
        subtotalAmount: { $first: "$subtotalAmount" },
        discountAmount: { $first: "$discountAmount" },
        finalAmount: { $first: "$finalAmount" },
        taxableAmount: { $sum: { $ifNull: ["$taxBreakdown.taxableAmount", 0] } },
        cgstAmount: {
          $sum: { $ifNull: ["$taxBreakdown.taxBreakdown.cgstAmount", 0] }
        },
        sgstAmount: {
          $sum: { $ifNull: ["$taxBreakdown.taxBreakdown.sgstAmount", 0] }
        },
        igstAmount: {
          $sum: { $ifNull: ["$taxBreakdown.taxBreakdown.igstAmount", 0] }
        },
        taxTotal: {
          $sum: { $ifNull: ["$taxBreakdown.taxBreakdown.totalTax", 0] }
        },
        taxBreakdown: {
          $push: {
            $cond: [
              { $ne: ["$taxBreakdown", null] },
              "$taxBreakdown",
              "$$REMOVE"
            ]
          }
        }
      }
    },
    {
      $project: {
        transactionType: 1,
        transactionDate: 1,
        reference: 1,
        saleReference: 1,
        customerName: 1,
        subtotalAmount: 1,
        discountAmount: 1,
        finalAmount: 1,
        taxableAmount: 1,
        cgstAmount: 1,
        sgstAmount: 1,
        igstAmount: 1,
        taxTotal: 1,
        taxBreakdown: 1
      }
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalSalesAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$finalAmount",
                    0
                  ]
                }
              },
              totalReturnsAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "return"] },
                    "$finalAmount",
                    0
                  ]
                }
              },
              taxableSalesAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    {
                      $cond: [{ $gt: ["$taxableAmount", 0] }, "$taxableAmount", 0]
                    },
                    0
                  ]
                }
              },
              totalTaxableAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$taxableAmount",
                    0
                  ]
                }
              },
              totalReturnsTaxableAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "return"] },
                    "$taxableAmount",
                    0
                  ]
                }
              },
              nonTaxableSalesAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    {
                      $cond: [{ $eq: ["$taxableAmount", 0] }, "$finalAmount", 0]
                    },
                    0
                  ]
                }
              },
              taxableSalesCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$transactionType", "sale"] },
                        { $gt: ["$taxableAmount", 0] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              },
              nonTaxableSalesCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$transactionType", "sale"] },
                        { $eq: ["$taxableAmount", 0] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              },
              netTaxableAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$taxableAmount",
                    { $multiply: ["$taxableAmount", -1] }
                  ]
                }
              },
              netCgst: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$cgstAmount",
                    { $multiply: ["$cgstAmount", -1] }
                  ]
                }
              },
              netSgst: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$sgstAmount",
                    { $multiply: ["$sgstAmount", -1] }
                  ]
                }
              },
              netIgst: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$igstAmount",
                    { $multiply: ["$igstAmount", -1] }
                  ]
                }
              },
              netGst: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$taxTotal",
                    { $multiply: ["$taxTotal", -1] }
                  ]
                }
              }
            }
          },
          {
            $project: {
              _id: 0,
              totalSalesAmount: { $round: ["$totalSalesAmount", 2] },
              totalReturnsAmount: { $round: ["$totalReturnsAmount", 2] },
              netSalesAmount: {
                $round: [
                  { $subtract: ["$totalSalesAmount", "$totalReturnsAmount"] },
                  2
                ]
              },
              taxableSalesAmount: { $round: ["$taxableSalesAmount", 2] },
              totalTaxableAmount: { $round: ["$totalTaxableAmount", 2] },
              totalReturnsTaxableAmount: {
                $round: ["$totalReturnsTaxableAmount", 2]
              },
              nonTaxableSalesAmount: {
                $round: ["$nonTaxableSalesAmount", 2]
              },
              taxableSalesCount: 1,
              nonTaxableSalesCount: 1,
              netTaxableAmount: { $round: ["$netTaxableAmount", 2] },
              totalCgst: { $round: ["$netCgst", 2] },
              totalSgst: { $round: ["$netSgst", 2] },
              totalIgst: { $round: ["$netIgst", 2] },
              totalGst: { $round: ["$netGst", 2] }
            }
          }
        ],
        rateSummary: [
          { $unwind: "$taxBreakdown" },
          {
            $group: {
              _id: "$taxBreakdown.taxRate",
              taxableAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    "$taxBreakdown.taxableAmount",
                    { $multiply: ["$taxBreakdown.taxableAmount", -1] }
                  ]
                }
              },
              cgstAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    { $ifNull: ["$taxBreakdown.taxBreakdown.cgstAmount", 0] },
                    {
                      $multiply: [
                        { $ifNull: ["$taxBreakdown.taxBreakdown.cgstAmount", 0] },
                        -1
                      ]
                    }
                  ]
                }
              },
              sgstAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    { $ifNull: ["$taxBreakdown.taxBreakdown.sgstAmount", 0] },
                    {
                      $multiply: [
                        { $ifNull: ["$taxBreakdown.taxBreakdown.sgstAmount", 0] },
                        -1
                      ]
                    }
                  ]
                }
              },
              igstAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    { $ifNull: ["$taxBreakdown.taxBreakdown.igstAmount", 0] },
                    {
                      $multiply: [
                        { $ifNull: ["$taxBreakdown.taxBreakdown.igstAmount", 0] },
                        -1
                      ]
                    }
                  ]
                }
              },
              gstAmount: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "sale"] },
                    { $ifNull: ["$taxBreakdown.taxBreakdown.totalTax", 0] },
                    {
                      $multiply: [
                        { $ifNull: ["$taxBreakdown.taxBreakdown.totalTax", 0] },
                        -1
                      ]
                    }
                  ]
                }
              }
            }
          },
          {
            $project: {
              _id: 0,
              gstRate: "$_id",
              taxableAmount: { $round: ["$taxableAmount", 2] },
              cgstAmount: { $round: ["$cgstAmount", 2] },
              sgstAmount: { $round: ["$sgstAmount", 2] },
              igstAmount: { $round: ["$igstAmount", 2] },
              gstAmount: { $round: ["$gstAmount", 2] }
            }
          },
          { $sort: { gstRate: 1 } }
        ],
        transactions: [
          { $sort: { transactionDate: -1, _id: -1 } },
          { $skip: offset },
          { $limit: limit },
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
        ],
        pagination: [
          { $count: "total" },
          {
            $project: {
              _id: 0,
              total: 1,
              page: { $literal: page },
              limit: { $literal: limit },
              totalPages: {
                $cond: [
                  { $gt: ["$total", 0] },
                  { $ceil: { $divide: ["$total", limit] } },
                  1
                ]
              }
            }
          }
        ]
      }
    }
  ];
  return pipeline;
};

export const getGstReport = async (filters = {}) => {
  assertDbConnected();
  const [result] = await Sale.aggregate(gstReportPipeline(filters));
  const facet = result || {};
  const pagination = facet.pagination?.[0] || {
    page: filters.page || 1,
    limit: filters.limit || 20,
    total: 0,
    totalPages: 1
  };
  return {
    summary: facet.summary?.[0] || {
      totalSalesAmount: 0,
      totalReturnsAmount: 0,
      netSalesAmount: 0,
      taxableSalesAmount: 0,
      totalTaxableAmount: 0,
      totalReturnsTaxableAmount: 0,
      nonTaxableSalesAmount: 0,
      taxableSalesCount: 0,
      nonTaxableSalesCount: 0,
      netTaxableAmount: 0,
      totalCgst: 0,
      totalSgst: 0,
      totalIgst: 0,
      totalGst: 0
    },
    rateSummary: facet.rateSummary || [],
    transactions: facet.transactions || [],
    pagination
  };
};

export const getSalesAnalyticsSummary = async (filters = {}) => {
  assertDbConnected();
  const [salesRows, returnRows] = await Promise.all([
    Sale.aggregate([
      { $match: makeSaleMatch(filters) },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$totalAmount" },
          totalSales: { $sum: 1 },
          totalProductsSold: { $sum: totalUnitsExpression },
          totalDiscounts: { $sum: "$totalDiscount" },
          totalTax: { $sum: "$taxTotal" }
        }
      },
      {
        $project: {
          _id: 0,
          totalRevenue: { $round: ["$totalRevenue", 2] },
          totalSales: 1,
          totalProductsSold: 1,
          averageSaleValue: {
            $cond: [
              { $gt: ["$totalSales", 0] },
              { $round: [{ $divide: ["$totalRevenue", "$totalSales"] }, 2] },
              0
            ]
          },
          totalDiscounts: { $round: ["$totalDiscounts", 2] },
          totalTax: { $round: ["$totalTax", 2] }
        }
      }
    ]),
    SalesReturn.aggregate([
      { $match: makeReturnMatch(filters) },
      {
        $group: {
          _id: null,
          salesReturns: { $sum: "$refundAmount" },
          pendingRefundTotal: {
            $sum: {
              $cond: [
                { $eq: ["$refundStatus", "pending"] },
                "$refundAmount",
                0
              ]
            }
          }
        }
      },
      {
        $project: {
          _id: 0,
          salesReturns: { $round: ["$salesReturns", 2] },
          pendingRefundTotal: { $round: ["$pendingRefundTotal", 2] }
        }
      }
    ])
  ]);
  const summary = salesRows[0] || {};
  const returnSummary = returnRows[0] || {};
  const grossSales = summary.totalRevenue || 0;
  const salesReturns = returnSummary.salesReturns || 0;
  return {
    totalRevenue: grossSales,
    grossSales,
    salesReturns,
    netSales: round2(grossSales - salesReturns),
    pendingRefundTotal: returnSummary.pendingRefundTotal || 0,
    totalSales: summary.totalSales || 0,
    totalProductsSold: summary.totalProductsSold || 0,
    averageSaleValue: summary.averageSaleValue || 0,
    totalDiscounts: summary.totalDiscounts || 0,
    totalTax: summary.totalTax || 0
  };
};

const getTrendBucketStartDate = (date, granularity) => {
  const bucketStart = new Date(`${date}T00:00:00.000Z`);
  if (granularity === "weekly") {
    const daysSinceMonday = (bucketStart.getUTCDay() + 6) % 7;
    bucketStart.setUTCDate(bucketStart.getUTCDate() - daysSinceMonday);
  } else if (granularity === "monthly") {
    bucketStart.setUTCDate(1);
  }
  return bucketStart.toISOString().slice(0, 10);
};

export const getSalesTrendsAndSummary = async ({
  dateFrom = "",
  dateTo = "",
  granularity = "daily"
} = {}) => {
  assertDbConnected();
  const unitByGranularity = {
    daily: "day",
    weekly: "week",
    monthly: "month"
  };
  const unit = unitByGranularity[granularity];
  if (!unit) {
    throw new ApiError(400, "Invalid sales trend granularity.");
  }

  const dateTrunc = (dateField) => ({
    $dateTrunc: {
      date: dateField,
      unit,
      timezone: INDIA_TIMEZONE,
      ...(granularity === "weekly" ? { startOfWeek: "monday" } : {})
    }
  });
  const [salesBuckets, returnBuckets] = await Promise.all([
    Sale.aggregate([
      { $match: makeSaleMatch({ dateFrom, dateTo }) },
      {
        $group: {
          _id: dateTrunc("$saleDate"),
          revenue: { $sum: "$totalAmount" },
          salesCount: { $sum: 1 },
          productsSold: { $sum: totalUnitsExpression },
          totalDiscounts: { $sum: "$totalDiscount" },
          totalTax: { $sum: "$taxTotal" }
        }
      },
      {
        $project: {
          _id: 0,
          date: "$_id",
          revenue: { $round: ["$revenue", 2] },
          salesCount: 1,
          productsSold: 1,
          totalDiscounts: { $round: ["$totalDiscounts", 2] },
          totalTax: { $round: ["$totalTax", 2] }
        }
      },
      { $sort: { date: 1 } }
    ]),
    SalesReturn.aggregate([
      { $match: makeReturnMatch({ dateFrom, dateTo }) },
      {
        $group: {
          _id: dateTrunc("$returnDate"),
          salesReturns: { $sum: "$refundAmount" },
          pendingRefundTotal: {
            $sum: {
              $cond: [
                { $eq: ["$refundStatus", "pending"] },
                "$refundAmount",
                0
              ]
            }
          }
        }
      },
      {
        $project: {
          _id: 0,
          date: "$_id",
          salesReturns: { $round: ["$salesReturns", 2] },
          pendingRefundTotal: { $round: ["$pendingRefundTotal", 2] }
        }
      },
      { $sort: { date: 1 } }
    ])
  ]);
  const buckets = new Map();
  for (const bucket of salesBuckets) {
    const key = new Date(bucket.date).toISOString();
    buckets.set(key, {
      ...bucket,
      grossRevenue: bucket.revenue,
      salesReturns: 0,
      pendingRefundTotal: 0,
      netRevenue: bucket.revenue
    });
  }
  for (const bucket of returnBuckets) {
    const key = new Date(bucket.date).toISOString();
    const current = buckets.get(key) || {
      date: bucket.date,
      revenue: 0,
      grossRevenue: 0,
      salesCount: 0,
      productsSold: 0,
      totalDiscounts: 0,
      totalTax: 0,
      pendingRefundTotal: 0
    };
    current.salesReturns = bucket.salesReturns;
    current.pendingRefundTotal = bucket.pendingRefundTotal;
    current.netRevenue = round2(current.grossRevenue - bucket.salesReturns);
    buckets.set(key, current);
  }
  const sortedBuckets = [...buckets.values()].sort(
    (left, right) => new Date(left.date) - new Date(right.date)
  );
  const trends = sortedBuckets.map((bucket) => ({
    date: bucket.date,
    revenue: bucket.revenue,
    grossRevenue: bucket.grossRevenue,
    salesReturns: bucket.salesReturns,
    netRevenue: bucket.netRevenue,
    salesCount: bucket.salesCount,
    productsSold: bucket.productsSold
  }));
  const targetBucketKey = dateTo
    ? startOfIndiaBusinessDay(
        getTrendBucketStartDate(dateTo, granularity)
      ).toISOString()
    : sortedBuckets.length
      ? new Date(sortedBuckets[sortedBuckets.length - 1].date).toISOString()
      : "";
  const selectedBucket = buckets.get(targetBucketKey) || {};
  const grossSales = selectedBucket.grossRevenue || 0;
  const salesReturns = selectedBucket.salesReturns || 0;
  const totalSales = selectedBucket.salesCount || 0;

  return {
    trends,
    summary: {
      totalRevenue: grossSales,
      grossSales,
      salesReturns,
      netSales: round2(grossSales - salesReturns),
      pendingRefundTotal: selectedBucket.pendingRefundTotal || 0,
      totalSales,
      totalProductsSold: selectedBucket.productsSold || 0,
      averageSaleValue: totalSales
        ? round2(grossSales / totalSales)
        : 0,
      totalDiscounts: selectedBucket.totalDiscounts || 0,
      totalTax: selectedBucket.totalTax || 0
    }
  };
};

export const getSalesTrends = async (filters = {}) =>
  (await getSalesTrendsAndSummary(filters)).trends;

export const getTopSellingProducts = async ({
  dateFrom = "",
  dateTo = "",
  limit = 10
} = {}) => {
  assertDbConnected();
  return Sale.aggregate([
    { $match: makeSaleMatch({ dateFrom, dateTo }) },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.productId",
        productName: { $first: "$items.productName" },
        sku: { $first: "$items.sku" },
        unitsSold: { $sum: "$items.quantity" },
        revenue: { $sum: "$items.lineTotal" }
      }
    },
    {
      $project: {
        _id: 0,
        productId: "$_id",
        productName: 1,
        sku: 1,
        unitsSold: 1,
        revenue: { $round: ["$revenue", 2] }
      }
    },
    { $sort: { unitsSold: -1, revenue: -1, productName: 1 } },
    { $limit: limit }
  ]);
};

export const getCategorySales = async (filters = {}) => {
  assertDbConnected();
  return Sale.aggregate([
    { $match: makeSaleMatch(filters) },
    { $unwind: "$items" },
    {
      $lookup: {
        from: Product.collection.name,
        localField: "items.productId",
        foreignField: "_id",
        as: "currentProduct"
      }
    },
    {
      $unwind: {
        path: "$currentProduct",
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $lookup: {
        from: Category.collection.name,
        localField: "currentProduct.categoryId",
        foreignField: "_id",
        as: "currentCategory"
      }
    },
    {
      $unwind: {
        path: "$currentCategory",
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $group: {
        _id: { $ifNull: ["$currentCategory._id", null] },
        categoryName: {
          $first: {
            $ifNull: ["$currentCategory.name", "Uncategorized / unavailable"]
          }
        },
        productsSold: { $sum: "$items.quantity" },
        revenue: { $sum: "$items.lineTotal" }
      }
    },
    {
      $project: {
        _id: 0,
        categoryId: "$_id",
        categoryName: 1,
        productsSold: 1,
        revenue: { $round: ["$revenue", 2] }
      }
    },
    { $sort: { revenue: -1, categoryName: 1 } }
  ]);
};

export const getSalesReport = async ({
  dateFrom = "",
  dateTo = "",
  limit = 10
} = {}) => {
  const [summary, topProducts, categories] = await Promise.all([
    getSalesAnalyticsSummary({ dateFrom, dateTo }),
    getTopSellingProducts({ dateFrom, dateTo, limit }),
    getCategorySales({ dateFrom, dateTo })
  ]);
  return { summary, topProducts, categories };
};

export const getCashierSalesReport = async (filters = {}) => {
  assertDbConnected();
  return Sale.aggregate([
    { $match: makeSaleMatch(filters) },
    {
      $group: {
        _id: "$soldBy",
        totalRevenue: { $sum: "$totalAmount" },
        transactionCount: { $sum: 1 },
        totalUnitsSold: { $sum: totalUnitsExpression }
      }
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: "_id",
        foreignField: "_id",
        as: "cashier"
      }
    },
    {
      $unwind: {
        path: "$cashier",
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $project: {
        _id: 0,
        cashierId: "$_id",
        cashierName: {
          $ifNull: ["$cashier.name", "Former staff member"]
        },
        cashierEmail: { $ifNull: ["$cashier.email", ""] },
        cashierRole: { $ifNull: ["$cashier.role", "Unknown"] },
        transactionCount: 1,
        totalUnitsSold: 1,
        totalRevenue: { $round: ["$totalRevenue", 2] },
        averageTransactionValue: {
          $round: [{ $divide: ["$totalRevenue", "$transactionCount"] }, 2]
        }
      }
    },
    { $sort: { totalRevenue: -1, cashierName: 1 } }
  ]);
};

export const getCashierSalesDetails = async ({
  cashierId,
  dateFrom = "",
  dateTo = "",
  page = 1,
  limit = 15
}) => {
  assertDbConnected();
  const filter = {
    ...makeSaleMatch({ dateFrom, dateTo }),
    soldBy: cashierId
  };
  const offset = (page - 1) * limit;
  const [cashier, sales, totalSales] = await Promise.all([
    User.findById(cashierId, "name email role"),
    Sale.find(filter)
      .select(
        "saleNumber saleDate customerName totalAmount items.productName items.quantity"
      )
      .sort({ saleDate: -1, _id: -1 })
      .skip(offset)
      .limit(limit)
      .lean(),
    Sale.countDocuments(filter)
  ]);

  return {
    cashier: {
      cashierId,
      cashierName: cashier?.name || "Former staff member",
      cashierEmail: cashier?.email || "",
      cashierRole: cashier?.role || "Unknown"
    },
    sales,
    pagination: {
      page,
      limit,
      totalSales,
      totalPages: Math.ceil(totalSales / limit)
    }
  };
};
