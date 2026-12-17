import mongoose from "mongoose";
import { env } from "../config/env.js";
import { BATCH_STATUS } from "../constants/orderStatus.js";
import { Category } from "../models/Category.js";
import { InventoryBatch } from "../models/InventoryBatch.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const countResult = (rows = []) => rows[0]?.total || 0;
const pageCount = (total, limit) => Math.max(1, Math.ceil(total / limit));

export const buildStockValuationPipeline = ({
  search = "",
  categoryId = "",
  productId = "",
  stockStatus = "all",
  batchStatus = "all",
  productPage = 1,
  batchPage = 1,
  limit = 20,
  exportAll = false,
  now = new Date(),
  expiryAlertDays = env.expiryAlertDays
} = {}) => {
  const cutoff = new Date(now.getTime() + expiryAlertDays * 24 * 60 * 60 * 1000);
  const productMatch = {};
  if (categoryId) productMatch.categoryId = new mongoose.Types.ObjectId(categoryId);
  if (productId) productMatch._id = new mongoose.Types.ObjectId(productId);
  if (stockStatus === "out_of_stock") {
    productMatch.$expr = { $lte: [{ $ifNull: ["$totalStock", 0] }, 0] };
  } else if (stockStatus === "low_stock") {
    productMatch.$expr = {
      $and: [
        { $gt: [{ $ifNull: ["$totalStock", 0] }, 0] },
        { $lte: ["$totalStock", "$minStockLevel"] }
      ]
    };
  } else if (stockStatus === "in_stock") {
    productMatch.$expr = { $gt: ["$totalStock", "$minStockLevel"] };
  }

  const escapedSearch = escapeRegex(search);
  const productSearchMatch = search
    ? {
        $or: [
          { name: new RegExp(escapedSearch, "i") },
          { sku: new RegExp(escapedSearch, "i") },
          { barcode: new RegExp(escapedSearch, "i") },
          { "allBatches.batchNo": new RegExp(escapedSearch, "i") }
        ]
      }
    : null;
  const selectedStatus =
    batchStatus === "all" ? { $literal: true } : { $eq: ["$$batch.reportStatus", batchStatus] };
  const searchBatchMatch = search
    ? {
        $or: [
          { $eq: ["$_productMatchesSearch", true] },
          {
            $regexMatch: {
              input: { $ifNull: ["$$batch.batchNo", ""] },
              regex: escapedSearch,
              options: "i"
            }
          }
        ]
      }
    : { $literal: true };

  const batchMapping = {
    $map: {
      input: "$allBatches",
      as: "batch",
      in: {
        $mergeObjects: [
          "$$batch",
          {
            reportStatus: {
              $switch: {
                branches: [
                  {
                    case: {
                      $or: [
                        { $eq: ["$$batch.status", BATCH_STATUS.DEPLETED] },
                        { $lte: [{ $ifNull: ["$$batch.quantity", 0] }, 0] }
                      ]
                    },
                    then: "depleted"
                  },
                  {
                    case: {
                      $or: [
                        { $eq: ["$$batch.status", BATCH_STATUS.EXPIRED] },
                        {
                          $and: [
                            { $ne: [{ $ifNull: ["$$batch.expiryDate", null] }, null] },
                            { $lte: ["$$batch.expiryDate", now] }
                          ]
                        }
                      ]
                    },
                    then: "expired"
                  },
                  {
                    case: {
                      $and: [
                        { $ne: [{ $ifNull: ["$$batch.expiryDate", null] }, null] },
                        { $gt: ["$$batch.expiryDate", now] },
                        { $lte: ["$$batch.expiryDate", cutoff] }
                      ]
                    },
                    then: "near_expiry"
                  }
                ],
                default: "active"
              }
            }
          }
        ]
      }
    }
  };

  const valuationMapping = {
    $map: {
      input: "$valuationBatches",
      as: "batch",
      in: {
        $mergeObjects: [
          "$$batch",
          {
            costKnown: {
              $and: [
                { $isNumber: "$$batch.purchasePrice" },
                { $gte: ["$$batch.purchasePrice", 0] }
              ]
            },
            currentQuantity: {
              $cond: [
                {
                  $and: [
                    { $gt: ["$$batch.quantity", 0] },
                    { $ne: ["$$batch.reportStatus", "depleted"] }
                  ]
                },
                "$$batch.quantity",
                0
              ]
            },
            availableQuantity: {
              $cond: [
                {
                  $and: [
                    { $gt: ["$$batch.quantity", 0] },
                    { $in: ["$$batch.reportStatus", ["active", "near_expiry"]] }
                  ]
                },
                "$$batch.quantity",
                0
              ]
            }
          }
        ]
      }
    }
  };

  const valueMapping = {
    $map: {
      input: "$costedBatches",
      as: "batch",
      in: {
        $mergeObjects: [
          "$$batch",
          {
            value: {
              $cond: [
                { $gt: ["$$batch.currentQuantity", 0] },
                { $multiply: ["$$batch.currentQuantity", "$$batch.purchasePrice"] },
                0
              ]
            },
            missingCostQuantity: {
              $cond: [
                {
                  $and: [
                    { $gt: ["$$batch.currentQuantity", 0] },
                    { $eq: ["$$batch.costKnown", false] }
                  ]
                },
                "$$batch.currentQuantity",
                0
              ]
            }
          }
        ]
      }
    }
  };

  const pipeline = [
    { $match: productMatch },
    {
      $lookup: {
        from: InventoryBatch.collection.name,
        localField: "_id",
        foreignField: "productId",
        as: "allBatches"
      }
    },
    {
      $lookup: {
        from: Category.collection.name,
        localField: "categoryId",
        foreignField: "_id",
        as: "category"
      }
    },
    ...(productSearchMatch ? [{ $match: productSearchMatch }] : []),
    {
      $addFields: {
        categoryName: { $ifNull: [{ $arrayElemAt: ["$category.name", 0] }, ""] },
        _productMatchesSearch: search
          ? {
              $or: [
                {
                  $regexMatch: {
                    input: { $ifNull: ["$name", ""] },
                    regex: escapedSearch,
                    options: "i"
                  }
                },
                {
                  $regexMatch: {
                    input: { $ifNull: ["$sku", ""] },
                    regex: escapedSearch,
                    options: "i"
                  }
                },
                {
                  $regexMatch: {
                    input: { $ifNull: ["$barcode", ""] },
                    regex: escapedSearch,
                    options: "i"
                  }
                }
              ]
            }
          : true,
        valuationBatches: batchMapping
      }
    },
    {
      $addFields: {
        costedBatches: valuationMapping
      }
    },
    {
      $addFields: {
        costedBatches: valueMapping
      }
    },
    {
      $addFields: {
        reportBatches: {
          $filter: {
            input: "$costedBatches",
            as: "batch",
            cond: {
              $and: [
                selectedStatus,
                searchBatchMatch
              ]
            }
          }
        }
      }
    },
    ...(batchStatus !== "all" ? [{ $match: { "reportBatches.0": { $exists: true } } }] : []),
    {
      $addFields: {
        hasBatchRecords: { $gt: [{ $size: "$allBatches" }, 0] },
        batchStockQuantity: {
          $sum: { $map: { input: "$reportBatches", as: "batch", in: "$$batch.currentQuantity" } }
        },
        availableBatchQuantity: {
          $sum: { $map: { input: "$reportBatches", as: "batch", in: "$$batch.availableQuantity" } }
        },
        batchKnownQuantity: {
          $sum: {
            $map: {
              input: "$reportBatches",
              as: "batch",
              in: {
                $cond: [
                  { $and: [{ $gt: ["$$batch.currentQuantity", 0] }, "$$batch.costKnown"] },
                  "$$batch.currentQuantity",
                  0
                ]
              }
            }
          }
        },
        batchValuation: {
          $sum: { $map: { input: "$reportBatches", as: "batch", in: "$$batch.value" } }
        },
        batchMissingCostQuantity: {
          $sum: { $map: { input: "$reportBatches", as: "batch", in: "$$batch.missingCostQuantity" } }
        },
        nearExpiryValue: {
          $sum: {
            $map: {
              input: "$reportBatches",
              as: "batch",
              in: {
                $cond: [
                  { $eq: ["$$batch.reportStatus", "near_expiry"] },
                  "$$batch.value",
                  0
                ]
              }
            }
          }
        },
        expiredValue: {
          $sum: {
            $map: {
              input: "$reportBatches",
              as: "batch",
              in: {
                $cond: [
                  { $eq: ["$$batch.reportStatus", "expired"] },
                  "$$batch.value",
                  0
                ]
              }
            }
          }
        }
      }
    },
    {
      $addFields: {
        totalStockQuantity: {
          $cond: ["$hasBatchRecords", "$batchStockQuantity", { $ifNull: ["$totalStock", 0] }]
        },
        availableStockQuantity: {
          $cond: ["$hasBatchRecords", "$availableBatchQuantity", { $ifNull: ["$totalStock", 0] }]
        },
        totalStockValuation: {
          $cond: [
            "$hasBatchRecords",
            "$batchValuation",
            {
              $cond: [
                {
                  $and: [
                    { $gt: [{ $ifNull: ["$totalStock", 0] }, 0] },
                    { $isNumber: "$costPrice" },
                    { $gte: ["$costPrice", 0] }
                  ]
                },
                { $multiply: ["$totalStock", "$costPrice"] },
                0
              ]
            }
          ]
        },
        unvaluedStockQuantity: {
          $cond: [
            "$hasBatchRecords",
            "$batchMissingCostQuantity",
            {
              $cond: [
                {
                  $and: [
                    { $gt: [{ $ifNull: ["$totalStock", 0] }, 0] },
                    {
                      $not: [
                        {
                          $and: [
                            { $isNumber: "$costPrice" },
                            { $gte: ["$costPrice", 0] }
                          ]
                        }
                      ]
                    }
                  ]
                },
                "$totalStock",
                0
              ]
            }
          ]
        },
        purchaseCostPerUnit: {
          $cond: [
            "$hasBatchRecords",
            {
              $cond: [
                { $gt: ["$batchKnownQuantity", 0] },
                { $divide: ["$batchValuation", "$batchKnownQuantity"] },
                null
              ]
            },
            {
              $cond: [
                {
                  $and: [
                    { $isNumber: "$costPrice" },
                    { $gte: ["$costPrice", 0] }
                  ]
                },
                "$costPrice",
                null
              ]
            }
          ]
        },
        costSource: {
          $cond: [
            "$hasBatchRecords",
            {
              $cond: [{ $gt: ["$batchKnownQuantity", 0] }, "batch_snapshots", "missing"]
            },
            {
              $cond: [
                { $and: [{ $isNumber: "$costPrice" }, { $gte: ["$costPrice", 0] }] },
                "product_cost",
                "missing"
              ]
            }
          ]
        },
        stockStatus: {
          $switch: {
            branches: [
              {
                case: { $lte: [{ $ifNull: ["$totalStock", 0] }, 0] },
                then: "out_of_stock"
              },
              {
                case: { $lte: ["$totalStock", "$minStockLevel"] },
                then: "low_stock"
              }
            ],
            default: "in_stock"
          }
        }
      }
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalProducts: { $sum: 1 },
              activeProducts: { $sum: { $cond: ["$isActive", 1, 0] } },
              lowStockProducts: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$isActive", true] },
                        { $gt: [{ $ifNull: ["$totalStock", 0] }, 0] },
                        { $lte: ["$totalStock", "$minStockLevel"] }
                      ]
                    },
                    1,
                    0
                  ]
                }
              },
              totalStockQuantity: { $sum: "$totalStockQuantity" },
              totalStockValuation: { $sum: "$totalStockValuation" },
              nearExpiryStockValue: { $sum: "$nearExpiryValue" },
              expiredStockValue: { $sum: "$expiredValue" },
              unvaluedStockQuantity: { $sum: "$unvaluedStockQuantity" }
            }
          },
          { $project: { _id: 0 } }
        ],
        products: [
          { $sort: { name: 1, _id: 1 } },
          ...(!exportAll ? [{ $skip: (productPage - 1) * limit }, { $limit: limit }] : []),
          {
            $project: {
              _id: 1,
              name: 1,
              sku: 1,
              barcode: 1,
              categoryName: 1,
              isActive: 1,
              stockStatus: 1,
              totalStock: 1,
              minStockLevel: 1,
              availableStockQuantity: 1,
              totalStockValuation: 1,
              purchaseCostPerUnit: 1,
              costSource: 1,
              unvaluedStockQuantity: 1,
              sellingPrice: 1,
              potentialSellingValue: {
                $multiply: ["$availableStockQuantity", { $ifNull: ["$sellingPrice", 0] }]
              },
              quantitySource: {
                $cond: ["$hasBatchRecords", "inventory_batches", "product_total_stock"]
              }
            }
          }
        ],
        productCount: [{ $count: "total" }],
        batches: [
          { $unwind: "$reportBatches" },
          {
            $sort: {
              "reportBatches.expiryDate": 1,
              name: 1,
              "reportBatches.batchNo": 1,
              "reportBatches._id": 1
            }
          },
          ...(!exportAll ? [{ $skip: (batchPage - 1) * limit }, { $limit: limit }] : []),
          {
            $project: {
              _id: "$reportBatches._id",
              productId: "$_id",
              productName: "$name",
              sku: 1,
              barcode: 1,
              categoryName: 1,
              batchNo: "$reportBatches.batchNo",
              remainingQuantity: "$reportBatches.quantity",
              purchaseCostPerUnit: {
                $cond: ["$reportBatches.costKnown", "$reportBatches.purchasePrice", null]
              },
              batchValue: {
                $cond: [
                  { $eq: ["$reportBatches.reportStatus", "depleted"] },
                  0,
                  {
                    $cond: [
                      "$reportBatches.costKnown",
                      "$reportBatches.value",
                      null
                    ]
                  }
                ]
              },
              costMissing: {
                $and: [
                  { $gt: ["$reportBatches.quantity", 0] },
                  { $ne: ["$reportBatches.reportStatus", "depleted"] },
                  { $eq: ["$reportBatches.costKnown", false] }
                ]
              },
              expiryDate: "$reportBatches.expiryDate",
              status: "$reportBatches.reportStatus"
            }
          }
        ],
        batchCount: [{ $unwind: "$reportBatches" }, { $count: "total" }]
      }
    }
  ];

  return pipeline;
};

export const getStockValuationReport = async (filters = {}) => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }

  const {
    productPage = 1,
    batchPage = 1,
    limit = 20,
    search = "",
    categoryId = "",
    productId = "",
    stockStatus = "all",
    batchStatus = "all",
    exportAll = false
  } = filters;
  const now = new Date();
  const [aggregateResult, category, product] = await Promise.all([
    Product.aggregate(
      buildStockValuationPipeline({
        ...filters,
        now,
        expiryAlertDays: env.expiryAlertDays
      })
    ).exec(),
    categoryId
      ? Category.findById(categoryId).select("name").lean()
      : Promise.resolve(null),
    productId
      ? Product.findById(productId).select("name sku").lean()
      : Promise.resolve(null)
  ]);
  const result = aggregateResult?.[0] || {};
  const summary = result.summary?.[0] || {
    totalProducts: 0,
    activeProducts: 0,
    lowStockProducts: 0,
    totalStockQuantity: 0,
    totalStockValuation: 0,
    nearExpiryStockValue: 0,
    expiredStockValue: 0,
    unvaluedStockQuantity: 0
  };
  const productTotal = countResult(result.productCount);
  const batchTotal = countResult(result.batchCount);

  return {
    summary,
    products: result.products || [],
    batches: result.batches || [],
    filters: {
      search,
      categoryId,
      categoryName: category?.name || "",
      productId,
      productLabel: product ? `${product.name} (${product.sku})` : "",
      stockStatus,
      batchStatus
    },
    expiryAlertDays: env.expiryAlertDays,
    generatedAt: now,
    pagination: {
      products: {
        page: exportAll ? 1 : productPage,
        limit,
        total: productTotal,
        totalPages: pageCount(productTotal, limit)
      },
      batches: {
        page: exportAll ? 1 : batchPage,
        limit,
        total: batchTotal,
        totalPages: pageCount(batchTotal, limit)
      }
    }
  };
};
