import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";
import { BATCH_STATUS } from "../constants/orderStatus.js";
import { SALE_STATUS } from "../constants/sales.js";
import { STOCK_MOVEMENT_TYPES } from "../constants/stockTypes.js";
import { InventoryBatch } from "../models/InventoryBatch.js";
import { Product } from "../models/Product.js";
import { Sale } from "../models/Sale.js";
import { SalesReturn } from "../models/SalesReturn.js";
import { StockMovement } from "../models/StockMovement.js";
import {
  calculateProportionalPoints,
  recordLoyaltyTransaction
} from "./loyalty.service.js";
import { generateSequenceNumber } from "../utils/sequenceGenerator.js";
import { ApiError } from "../utils/ApiError.js";
import { recordStockMovement } from "./stockMovement.service.js";
import { buildAuditChanges, recordAuditLog } from "./auditLog.service.js";

const idempotencyKeyPattern = /^[A-Za-z0-9._:-]{8,128}$/;

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const round2 = (value) => {
  const amount = Math.round((value + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(amount)) {
    throw new ApiError(400, "Return amount is outside the supported currency range.");
  }
  return amount;
};

const proportionalAmount = (amount, quantity, purchasedQuantity) =>
  round2((amount * quantity) / purchasedQuantity);

const incrementalAmount = (amount, previousQuantity, nextQuantity, purchasedQuantity) =>
  round2(
    proportionalAmount(amount, nextQuantity, purchasedQuantity) -
      proportionalAmount(amount, previousQuantity, purchasedQuantity)
  );

export const calculateReturnLineAmounts = (
  saleItem,
  previousReturnedQuantity,
  returnQuantity
) => {
  const purchasedQuantity = Number(saleItem.quantity);
  if (
    !Number.isSafeInteger(purchasedQuantity) ||
    purchasedQuantity <= 0 ||
    !Number.isSafeInteger(previousReturnedQuantity) ||
    previousReturnedQuantity < 0 ||
    !Number.isSafeInteger(returnQuantity) ||
    returnQuantity <= 0 ||
    previousReturnedQuantity + returnQuantity > purchasedQuantity
  ) {
    throw new ApiError(400, "Return quantity exceeds the remaining eligible quantity.");
  }

  const nextReturnedQuantity = previousReturnedQuantity + returnQuantity;
  const originalTax = saleItem.taxBreakdown || {};
  const taxBreakdown = {
    taxType: originalTax.taxType,
    cgstAmount:
      originalTax.cgstAmount == null
        ? null
        : incrementalAmount(
            originalTax.cgstAmount,
            previousReturnedQuantity,
            nextReturnedQuantity,
            purchasedQuantity
          ),
    sgstAmount:
      originalTax.sgstAmount == null
        ? null
        : incrementalAmount(
            originalTax.sgstAmount,
            previousReturnedQuantity,
            nextReturnedQuantity,
            purchasedQuantity
          ),
    igstAmount:
      originalTax.igstAmount == null
        ? null
        : incrementalAmount(
            originalTax.igstAmount,
            previousReturnedQuantity,
            nextReturnedQuantity,
            purchasedQuantity
          ),
    totalTax: incrementalAmount(
      originalTax.totalTax,
      previousReturnedQuantity,
      nextReturnedQuantity,
      purchasedQuantity
    )
  };

  return {
    quantity: returnQuantity,
    unitSellingPrice: saleItem.unitSellingPrice,
    subtotalAmount: incrementalAmount(
      saleItem.lineSubtotal,
      previousReturnedQuantity,
      nextReturnedQuantity,
      purchasedQuantity
    ),
    discountAmount: incrementalAmount(
      saleItem.lineDiscount,
      previousReturnedQuantity,
      nextReturnedQuantity,
      purchasedQuantity
    ),
    taxableAmount: incrementalAmount(
      saleItem.taxableAmount,
      previousReturnedQuantity,
      nextReturnedQuantity,
      purchasedQuantity
    ),
    taxRate: saleItem.taxRate,
    taxBreakdown,
    refundAmount: incrementalAmount(
      saleItem.lineTotal,
      previousReturnedQuantity,
      nextReturnedQuantity,
      purchasedQuantity
    )
  };
};

const makeRequestFingerprint = ({ saleId, items, reason = "" }) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        saleId: saleId.toString(),
        items: [...items]
          .sort((left, right) => left.saleItemIndex - right.saleItemIndex)
          .map(({ saleItemIndex, quantity, batchId }) => ({
            saleItemIndex,
            quantity,
            batchId: batchId ? batchId.toString() : ""
          })),
        reason: reason.trim()
      })
    )
    .digest("hex");

const getReturnByIdempotencyKey = async (
  createdBy,
  idempotencyKey,
  session = null
) => {
  let query = SalesReturn.findOne({ createdBy, idempotencyKey });
  if (session && typeof query.session === "function") {
    query = query.session(session);
  }
  if (typeof query.select === "function") {
    query = query.select("+requestFingerprint");
  }
  return query.lean();
};

const assertSameRequest = (existingReturn, fingerprint) => {
  if (existingReturn.requestFingerprint !== fingerprint) {
    throw new ApiError(
      409,
      "This return identifier was already used with different return details."
    );
  }
  return existingReturn;
};

const toPublicSalesReturn = (salesReturn) => {
  const result =
    typeof salesReturn?.toObject === "function"
      ? salesReturn.toObject()
      : { ...salesReturn };
  delete result.idempotencyKey;
  delete result.requestFingerprint;
  delete result.__v;
  return result;
};

const isTransactionUnavailable = (error) => {
  const message = error?.message || "";
  return (
    error?.code === 20 ||
    message.includes("Transaction numbers are only allowed on a replica set") ||
    message.includes("does not support transactions") ||
    message.includes("Transaction support is not available")
  );
};

const normalizePersistenceValidationError = (error) => {
  if (error?.name === "CastError") {
    return new ApiError(400, `Invalid value for '${error.path}'.`, [
      { field: error.path || "request", message: error.message }
    ]);
  }
  if (error?.name === "ValidationError" || error?.code === 121) {
    const errors = Object.values(error.errors || {}).map((item) => ({
      field: item.path || "request",
      message: item.message || "Value failed database validation."
    }));
    return new ApiError(400, "Sales return data failed database validation.", errors);
  }
  return null;
};

const isValidReturnBatch = (batch, now) =>
  Boolean(
    batch &&
      batch.status !== BATCH_STATUS.EXPIRED &&
      (!batch.expiryDate || new Date(batch.expiryDate) > now)
  );

const resolveRecordedSaleBatch = ({ saleItem, movements, batches }) => {
  const productId = saleItem.productId.toString();
  const matchingMovements = movements.filter(
    (movement) =>
      movement.productId.toString() === productId &&
      (movement.batchId || movement.batchNo) &&
      movement.quantity >= saleItem.quantity
  );
  if (matchingMovements.length !== 1) {
    return { known: false, batch: null };
  }

  const movement = matchingMovements[0];
  const batch = batches.find(
    (candidate) =>
      candidate.productId.toString() === productId &&
      (movement.batchId
        ? candidate._id.toString() === movement.batchId.toString()
        : candidate.batchNo === movement.batchNo)
  );
  return {
    known: true,
    batch: batch || null,
    batchNo: movement.batchNo || ""
  };
};

export const getReturnableSale = async ({ saleId = "", saleNumber = "" }) => {
  assertDbConnected();
  let saleQuery;
  if (saleId) {
    if (!mongoose.isValidObjectId(saleId)) {
      throw new ApiError(400, "Invalid sale ID.");
    }
    saleQuery = Sale.findById(saleId);
  } else {
    const normalizedSaleNumber = saleNumber.trim().toUpperCase();
    saleQuery = Sale.findOne({ saleNumber: normalizedSaleNumber });
  }

  const sale = await saleQuery.lean();
  if (!sale) throw new ApiError(404, "Sale not found.");
  if (sale.status !== SALE_STATUS.COMPLETED) {
    throw new ApiError(409, "Only completed sales can be returned.");
  }

  const productIds = [
    ...new Set((sale.items || []).map((item) => item.productId.toString()))
  ].map((id) => new mongoose.Types.ObjectId(id));
  const [previousReturns, batches, saleMovements] = await Promise.all([
    SalesReturn.find({ saleId: sale._id })
      .populate("createdBy", "name role")
      .sort({ returnDate: -1 })
      .lean(),
    InventoryBatch.find({ productId: { $in: productIds } }).lean(),
    StockMovement.find({
      referenceType: "Sale",
      referenceId: sale.saleNumber,
      movementType: STOCK_MOVEMENT_TYPES.SALE,
      productId: { $in: productIds }
    }).lean()
  ]);
  const now = new Date();

  return {
    sale: {
      ...sale,
      items: (sale.items || []).map((item) => ({
        ...item,
        returnedQuantity: Number(item.returnedQuantity) || 0,
        remainingReturnableQuantity:
          item.quantity - (Number(item.returnedQuantity) || 0),
        ...(() => {
          const recorded = resolveRecordedSaleBatch({
            saleItem: item,
            movements: saleMovements,
            batches
          });
          const options = recorded.known
            ? recorded.batch && isValidReturnBatch(recorded.batch, now)
              ? [recorded.batch]
              : []
            : batches.filter(
                (batch) =>
                  batch.productId.toString() === item.productId.toString() &&
                  isValidReturnBatch(batch, now)
              );
          return {
            returnBatchOptions: options.map((batch) => ({
              _id: batch._id,
              batchNo: batch.batchNo,
              quantity: batch.quantity,
              expiryDate: batch.expiryDate
            })),
            defaultReturnBatchId:
              recorded.known && options.length === 1
                ? options[0]._id
                : "",
            returnBatchError:
              options.length > 0
                ? ""
                : recorded.known
                  ? "The original batch is missing or expired; this item cannot be returned."
                  : "No existing non-expired inventory batch is available for this product."
          };
        })()
      }))
    },
    previousReturns
  };
};

export const createSalesReturn = async ({
  saleId,
  items,
  reason = "",
  createdBy,
  auditActor,
  idempotencyKey
}) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(saleId) || !mongoose.isValidObjectId(createdBy)) {
    throw new ApiError(400, "A valid sale and authenticated user are required.");
  }
  if (typeof idempotencyKey !== "string" || !idempotencyKeyPattern.test(idempotencyKey)) {
    throw new ApiError(
      400,
      "A valid Idempotency-Key header (8-128 letters, digits, or . _ : -) is required."
    );
  }
  const fingerprint = makeRequestFingerprint({ saleId, items, reason });
  let session;
  let returnWasCreated = false;

  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      returnWasCreated = false;
      const existingReturn = await getReturnByIdempotencyKey(
        createdBy,
        idempotencyKey,
        session
      );
      if (existingReturn) {
        result = assertSameRequest(existingReturn, fingerprint);
        return;
      }

      const sale = await Sale.findById(saleId).session(session);
      if (!sale) throw new ApiError(404, "Sale not found.");
      if (sale.status !== SALE_STATUS.COMPLETED) {
        throw new ApiError(409, "Only completed sales can be returned.");
      }

      const seenIndexes = new Set();
      const returnItems = [];
      let subtotalAmount = 0;
      let discountAmount = 0;
      let taxableAmount = 0;
      let taxTotal = 0;
      let refundAmount = 0;

      for (const requestedItem of items) {
        const { saleItemIndex, quantity } = requestedItem;
        if (seenIndexes.has(saleItemIndex)) {
          throw new ApiError(400, "A sale item may only appear once per return.");
        }
        seenIndexes.add(saleItemIndex);
        const saleItem = sale.items[saleItemIndex];
        if (!saleItem) {
          throw new ApiError(400, "A requested item is not part of this sale.");
        }
        const previousReturnedQuantity = Number(saleItem.returnedQuantity) || 0;
        const nextReturnedQuantity = previousReturnedQuantity + quantity;
        const amounts = calculateReturnLineAmounts(
          saleItem,
          previousReturnedQuantity,
          quantity
        );
        subtotalAmount = round2(subtotalAmount + amounts.subtotalAmount);
        discountAmount = round2(discountAmount + amounts.discountAmount);
        taxableAmount = round2(taxableAmount + amounts.taxableAmount);
        taxTotal = round2(taxTotal + amounts.taxBreakdown.totalTax);
        refundAmount = round2(refundAmount + amounts.refundAmount);
        returnItems.push({
          saleItemIndex,
          productId: saleItem.productId,
          productName: saleItem.productName,
          sku: saleItem.sku,
          unit: saleItem.unit,
          requestedBatchId: requestedItem.batchId || "",
          ...amounts
        });
      }

      const productIds = [
        ...new Set(returnItems.map((item) => item.productId.toString()))
      ].map((id) => new mongoose.Types.ObjectId(id));
      const [products, batches, saleMovements] = await Promise.all([
        Product.find({ _id: { $in: productIds } }, null, { session }).lean(),
        InventoryBatch.find(
          { productId: { $in: productIds } },
          null,
          { session }
        ).lean(),
        StockMovement.find({
          referenceType: "Sale",
          referenceId: sale.saleNumber,
          movementType: STOCK_MOVEMENT_TYPES.SALE,
          productId: { $in: productIds }
        }, null, { session }).lean()
      ]);
      const productsById = new Map(
        products.map((product) => [product._id.toString(), product])
      );
      const batchesById = new Map(
        batches.map((batch) => [batch._id.toString(), batch])
      );
      const batchTotals = new Map();
      for (const batch of batches) {
        const key = batch.productId.toString();
        batchTotals.set(key, (batchTotals.get(key) || 0) + batch.quantity);
      }
      const productStocks = new Map();
      for (const productId of productIds) {
        const key = productId.toString();
        const product = productsById.get(key);
        if (!product) {
          throw new ApiError(
            404,
            "A returned product no longer exists; no return or stock update was processed."
          );
        }
        if (
          !Number.isSafeInteger(product.totalStock) ||
          product.totalStock !== (batchTotals.get(key) || 0)
        ) {
          throw new ApiError(
            409,
            `Inventory batches for '${product.name}' do not match product stock. Reconcile inventory before accepting this return.`
          );
        }
        productStocks.set(key, product.totalStock);
      }

      const now = new Date();
      for (const item of returnItems) {
        const saleItem = sale.items[item.saleItemIndex];
        const recorded = resolveRecordedSaleBatch({
          saleItem,
          movements: saleMovements,
          batches
        });
        const selectedBatchId = item.requestedBatchId;
        let batch;

        if (recorded.known) {
          if (!recorded.batch) {
            throw new ApiError(
              409,
              "The original inventory batch is missing. Restore or reconcile that batch before accepting this return."
            );
          }
          if (!isValidReturnBatch(recorded.batch, now)) {
            throw new ApiError(
              400,
              "Expired products cannot be accepted for return."
            );
          }
          if (
            selectedBatchId &&
            selectedBatchId !== recorded.batch._id.toString()
          ) {
            throw new ApiError(
              400,
              "This sale has a recorded source batch; the return must use that batch."
            );
          }
          batch = recorded.batch;
        } else {
          batch = batchesById.get(selectedBatchId);
          if (
            !batch ||
            batch.productId.toString() !== item.productId.toString()
          ) {
            throw new ApiError(
              400,
              "Select an existing inventory batch for each returned product."
            );
          }
          if (!isValidReturnBatch(batch, now)) {
            throw new ApiError(
              400,
              "Expired products cannot be accepted for return."
            );
          }
        }

        item.batchAllocations = [
          {
            batchId: batch._id,
            batchNo: batch.batchNo,
            quantity: item.quantity,
            expiryDate: batch.expiryDate,
            purchasePrice: batch.purchasePrice
          }
        ];
        item.stockStatus = "restocked";
        delete item.requestedBatchId;
      }

      const returnNumber = await generateSequenceNumber("RETURN", session);
      const returnId = new mongoose.Types.ObjectId();
      const returnDate = new Date();
      const grossRefundAmount = refundAmount;
      const totalBeforeLoyalty =
        sale.loyaltyTotalBeforeRedemption ?? sale.totalAmount;
      const previousReturnedGrossAmount =
        Number(sale.loyaltyReturnedGrossAmount) || 0;
      const nextReturnedGrossAmount = round2(
        previousReturnedGrossAmount + grossRefundAmount
      );
      const loyaltyDeductionAmount =
        (Number(sale.loyaltyRedeemedAmount) || 0) > 0 &&
        Number(totalBeforeLoyalty) > 0
          ? incrementalAmount(
              sale.loyaltyRedeemedAmount,
              previousReturnedGrossAmount,
              nextReturnedGrossAmount,
              totalBeforeLoyalty
            )
          : 0;
      if (loyaltyDeductionAmount > grossRefundAmount) {
        throw new ApiError(409, "Loyalty redemption data is inconsistent with this sale.");
      }
      refundAmount = round2(grossRefundAmount - loyaltyDeductionAmount);

      const previousReturnedEligibleAmount =
        Number(sale.loyaltyReturnedEligibleAmount) || 0;
      const nextReturnedEligibleAmount = round2(
        previousReturnedEligibleAmount + taxableAmount
      );
      const earnedPoints = Number(sale.loyaltyEarnedPoints) || 0;
      const eligibleSaleAmount = Number(sale.taxableAmount) || 0;
      const earnedPointsReversed =
        earnedPoints > 0 && eligibleSaleAmount > 0
          ? Math.max(
              0,
              calculateProportionalPoints(
                earnedPoints,
                Math.min(nextReturnedEligibleAmount, eligibleSaleAmount),
                eligibleSaleAmount
              ) - (Number(sale.loyaltyEarnedPointsReversed) || 0)
            )
          : 0;
      const redeemedPoints = Number(sale.loyaltyRedeemedPoints) || 0;
      const redeemedPointsRestored =
        redeemedPoints > 0 && Number(totalBeforeLoyalty) > 0
          ? Math.max(
              0,
              calculateProportionalPoints(
                redeemedPoints,
                Math.min(nextReturnedGrossAmount, Number(totalBeforeLoyalty)),
                Number(totalBeforeLoyalty)
              ) - (Number(sale.loyaltyRedeemedPointsRestored) || 0)
            )
          : 0;

      for (const item of returnItems) {
        const productId = item.productId.toString();
        const currentStock = productStocks.get(productId);
        const batchAllocation = item.batchAllocations[0];
        const restoredBatch = await InventoryBatch.findOneAndUpdate(
          {
            _id: batchAllocation.batchId,
            productId: item.productId,
            status: { $ne: BATCH_STATUS.EXPIRED },
            $or: [
              { expiryDate: null },
              { expiryDate: { $gt: now } }
            ]
          },
          {
            $inc: { quantity: item.quantity },
            $set: { status: BATCH_STATUS.ACTIVE }
          },
          { session, new: true }
        );
        if (!restoredBatch) {
          throw new ApiError(
            409,
            "The selected inventory batch is no longer available or has expired. Refresh and retry."
          );
        }
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: item.productId, totalStock: currentStock },
          { $inc: { totalStock: item.quantity } },
          { session, new: true }
        );
        if (!updatedProduct) {
          throw new ApiError(
            409,
            "Product stock changed during return. Refresh and retry."
          );
        }
        productStocks.set(productId, updatedProduct.totalStock);
        batchAllocation.batchId = restoredBatch._id;
        batchAllocation.batchNo = restoredBatch.batchNo;
        batchAllocation.expiryDate = restoredBatch.expiryDate;
        batchAllocation.purchasePrice = restoredBatch.purchasePrice;

        await recordStockMovement(
          {
            productId: item.productId,
            batchId: restoredBatch._id,
            batchNo: restoredBatch.batchNo,
            movementType: STOCK_MOVEMENT_TYPES.RETURN,
            quantity: item.quantity,
            quantityDelta: item.quantity,
            previousStock: currentStock,
            updatedStock: updatedProduct.totalStock,
            reason: "Returned stock added to inventory",
            notes: `Return ${returnNumber}; sale ${sale.saleNumber}${
              reason.trim() ? `; ${reason.trim()}` : ""
            }`,
            referenceType: "Return",
            referenceId: returnNumber,
            createdBy
          },
          session
        );
      }

      const [createdReturn] = await SalesReturn.create(
        [
          {
            _id: returnId,
            returnNumber,
            saleId: sale._id,
            saleNumber: sale.saleNumber,
            returnDate,
            items: returnItems,
            subtotalAmount,
            discountAmount,
            taxableAmount,
            taxTotal,
            refundAmount,
            loyaltyDeductionAmount,
            loyaltyEarnedPointsReversed: earnedPointsReversed,
            loyaltyRedeemedPointsRestored: redeemedPointsRestored,
            reason: reason.trim(),
            refundStatus: "pending",
            refundMethod: sale.payments?.some(
              (payment) => payment.mode === "razorpay"
            )
              ? "razorpay"
              : "manual",
            createdBy,
            idempotencyKey,
            requestFingerprint: fingerprint
          }
        ],
        { session }
      );
      returnWasCreated = true;

      for (const item of returnItems) {
        const saleItemPath = `items.${item.saleItemIndex}`;
        const returnedQuantityPath = `${saleItemPath}.returnedQuantity`;
        const updatedSale = await Sale.updateOne(
          {
            _id: sale._id,
            status: SALE_STATUS.COMPLETED,
            [returnedQuantityPath]:
              (Number(sale.items[item.saleItemIndex].returnedQuantity) || 0) === 0
                ? { $in: [null, 0] }
                : Number(sale.items[item.saleItemIndex].returnedQuantity),
            [`${saleItemPath}.quantity`]: {
              $gte:
                (Number(sale.items[item.saleItemIndex].returnedQuantity) || 0) +
                item.quantity
            }
          },
          { $inc: { [returnedQuantityPath]: item.quantity } },
          { session }
        );
        if (updatedSale.modifiedCount !== 1) {
          throw new ApiError(
            409,
            "Return quantity changed concurrently. Refresh the sale and try again."
          );
        }
      }
      if (sale.customerId && (earnedPointsReversed > 0 || redeemedPointsRestored > 0)) {
        if (earnedPointsReversed > 0) {
          await recordLoyaltyTransaction({
            customerId: sale.customerId,
            points: -earnedPointsReversed,
            type: "adjusted",
            sourceType: "sales_return",
            sourceId: `${returnId.toString()}:earned-reversal`,
            sourceNumber: returnNumber,
            reason: `Earned points reversed for return ${returnNumber}`,
            createdBy,
            auditActor,
            earnedTotalDelta: -earnedPointsReversed,
            allowNegativeBalance: true,
            session
          });
        }
        if (redeemedPointsRestored > 0) {
          await recordLoyaltyTransaction({
            customerId: sale.customerId,
            points: redeemedPointsRestored,
            type: "adjusted",
            sourceType: "sales_return",
            sourceId: `${returnId.toString()}:redemption-restoration`,
            sourceNumber: returnNumber,
            reason: `Redeemed points restored for return ${returnNumber}`,
            createdBy,
            auditActor,
            redeemedTotalDelta: -redeemedPointsRestored,
            session
          });
        }
      }
      const loyaltySaleUpdate = await Sale.updateOne(
        { _id: sale._id, status: SALE_STATUS.COMPLETED },
        {
          $inc: {
            loyaltyReturnedGrossAmount: grossRefundAmount,
            loyaltyReturnedEligibleAmount: taxableAmount,
            loyaltyEarnedPointsReversed: earnedPointsReversed,
            loyaltyRedeemedPointsRestored: redeemedPointsRestored
          }
        },
        { session }
      );
      if (loyaltySaleUpdate.modifiedCount !== 1) {
        throw new ApiError(
          409,
          "Sale loyalty totals changed during return. Refresh and retry."
        );
      }
      if (auditActor) {
        await recordAuditLog({
          actor: auditActor,
          action: "return",
          module: "sales-returns",
          recordId: createdReturn._id,
          recordReference: returnNumber,
          summary: "Sales return accepted and inventory restocked",
          changes: buildAuditChanges("sales-returns", {}, {
            returnNumber,
            saleNumber: sale.saleNumber,
            refundAmount,
            refundStatus: createdReturn.refundStatus,
            itemCount: returnItems.length
          }),
          session
        });
      }
      result = createdReturn;
    });
    if (returnWasCreated) {
      emitDashboardEvent(DASHBOARD_EVENTS.SALES_RETURNS_CHANGED, result._id);
      emitDashboardEvent(DASHBOARD_EVENTS.INVENTORY_CHANGED, result._id);
      if (
        Number(result.loyaltyEarnedPointsReversed) > 0 ||
        Number(result.loyaltyRedeemedPointsRestored) > 0
      ) {
        emitDashboardEvent(DASHBOARD_EVENTS.LOYALTY_CHANGED, result._id);
      }
      if (auditActor) {
        emitDashboardEvent(DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, result._id);
      }
    }
    return toPublicSalesReturn(result);
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      throw new ApiError(
        503,
        "Sales returns require a transaction-capable MongoDB deployment. No return or inventory change was processed."
      );
    }
    if (error?.code === 11000) {
      const existingReturn = await getReturnByIdempotencyKey(
        createdBy,
        idempotencyKey
      );
      if (existingReturn) {
        return toPublicSalesReturn(
          assertSameRequest(existingReturn, fingerprint)
        );
      }
      throw new ApiError(409, "A duplicate return request was detected. Please retry.");
    }
    const validationError = normalizePersistenceValidationError(error);
    if (validationError) throw validationError;
    throw error;
  } finally {
    if (session) await session.endSession();
  }
};

export const getSalesReturns = async ({
  search = "",
  stockStatus = "all",
  dateFrom = "",
  dateTo = "",
  page = 1,
  limit = 20
}) => {
  assertDbConnected();
  const filter = {};
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [
      { returnNumber: regex },
      { saleNumber: regex },
      { reason: regex },
      { "items.productName": regex },
      { "items.sku": regex }
    ];
  }
  if (stockStatus !== "all") filter["items.stockStatus"] = stockStatus;
  if (dateFrom || dateTo) {
    filter.returnDate = {};
    if (dateFrom) filter.returnDate.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
    if (dateTo) {
      const exclusiveEnd = new Date(`${dateTo}T00:00:00.000Z`);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      filter.returnDate.$lt = exclusiveEnd;
    }
  }

  const skip = (page - 1) * limit;
  const [returns, total, summaryRows] = await Promise.all([
    SalesReturn.find(filter)
      .populate("createdBy", "name role")
      .sort({ returnDate: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SalesReturn.countDocuments(filter),
    SalesReturn.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          returnCount: { $sum: 1 },
          refundTotal: { $sum: "$refundAmount" },
          pendingRefundTotal: {
            $sum: {
              $cond: [{ $ne: ["$refundStatus", "processed"] }, "$refundAmount", 0]
            }
          },
          restockedItems: {
            $sum: {
              $size: {
                $filter: {
                  input: "$items",
                  as: "item",
                  cond: {
                    $in: ["$$item.stockStatus", ["restocked", "approved"]]
                  }
                }
              }
            }
          }
        }
      }
    ])
  ]);
  const summary = summaryRows[0] || {
    returnCount: 0,
    refundTotal: 0,
    pendingRefundTotal: 0,
    restockedItems: 0
  };
  delete summary._id;

  return {
    returns,
    summary,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getSalesReturnById = async (returnId) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(returnId)) {
    throw new ApiError(400, "Invalid sales return ID.");
  }
  const salesReturn = await SalesReturn.findById(returnId)
    .populate("createdBy", "name role")
    .lean();
  if (!salesReturn) throw new ApiError(404, "Sales return not found.");
  return salesReturn;
};
