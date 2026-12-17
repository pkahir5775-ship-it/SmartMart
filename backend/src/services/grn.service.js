import mongoose from "mongoose";
import { Product } from "../models/Product.js";
import { Supplier } from "../models/Supplier.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { GoodsReceipt } from "../models/GoodsReceipt.js";
import { PO_STATUS } from "../constants/orderStatus.js";
import { STOCK_MOVEMENT_TYPES } from "../constants/stockTypes.js";
import { ApiError } from "../utils/ApiError.js";
import { generateSequenceNumber } from "../utils/sequenceGenerator.js";
import {
  addBatchStock,
  runWithOptionalTransaction
} from "./inventory.service.js";
import { recordStockMovement } from "./stockMovement.service.js";
import { buildAuditChanges, recordAuditLog } from "./auditLog.service.js";
import {
  createNotificationEvent,
  emitNotifications
} from "./notification.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const createGrn = async ({
  purchaseOrderId,
  items: rawItems,
  notes = "",
  receiptDate = "",
  userId,
  auditActor
}) => {
  assertDbConnected();

  const seenProducts = new Set();
  for (const item of rawItems) {
    if (seenProducts.has(item.productId)) {
      throw new ApiError(400, "Duplicate product rows in a single GRN are not allowed.");
    }
    seenProducts.add(item.productId);
  }

  const result = await runWithOptionalTransaction(async (session) => {
    const findOpts = session ? { session } : undefined;

    const po = await PurchaseOrder.findById(purchaseOrderId, null, findOpts);
    if (!po) {
      throw new ApiError(404, "Purchase order not found.");
    }

    if (![PO_STATUS.APPROVED, PO_STATUS.PARTIALLY_RECEIVED].includes(po.status)) {
      throw new ApiError(
        400,
        `Goods can only be received against an approved or partially received PO (current status: ${po.status}).`
      );
    }

    const supplier = await Supplier.findById(po.supplierId, null, findOpts).lean();
    if (!supplier) {
      throw new ApiError(400, "Supplier linked to this purchase order no longer exists.");
    }

    const poItemMap = new Map(
      po.items.map((item) => [item.productId.toString(), item])
    );

    const grnNumber = await generateSequenceNumber("GRN", session);

    let totalReceivedQuantity = 0;
    let totalAcceptedQuantity = 0;
    let totalDamagedQuantity = 0;
    let totalAmount = 0;
    const grnItems = [];

    for (const inputItem of rawItems) {
      const poItem = poItemMap.get(inputItem.productId);
      if (!poItem) {
        throw new ApiError(
          400,
          `Product '${inputItem.productId}' is not part of Purchase Order ${po.poNumber}.`
        );
      }

      const remainingQty = poItem.quantityOrdered - poItem.quantityReceived;
      if (inputItem.receivedQuantity > remainingQty) {
        throw new ApiError(
          400,
          `Received quantity (${inputItem.receivedQuantity}) exceeds remaining ordered quantity (${remainingQty}) for ${poItem.productName}.`
        );
      }

      const previouslyReceivedQuantity = poItem.quantityReceived;
      poItem.quantityReceived += inputItem.receivedQuantity;

      const batchNo = (inputItem.batchNo || grnNumber).trim().toUpperCase();
      const expiryDate = inputItem.expiryDate ? new Date(inputItem.expiryDate) : null;

      // Update inventory ONLY for accepted quantities
      if (inputItem.acceptedQuantity > 0) {
        const productBefore = await Product.findById(
          poItem.productId,
          null,
          findOpts
        );
        if (!productBefore) {
          throw new ApiError(404, `Product '${poItem.productName}' no longer exists.`);
        }

        const previousStock = productBefore.totalStock || 0;
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: poItem.productId },
          { $inc: { totalStock: inputItem.acceptedQuantity } },
          session ? { session, new: true } : { new: true }
        );

        const batch = await addBatchStock(
          {
            productId: poItem.productId,
            quantity: inputItem.acceptedQuantity,
            batchNo,
            purchasePrice: poItem.unitCost,
            expiryDate
          },
          session
        );

        await recordStockMovement(
          {
            productId: poItem.productId,
            batchId: batch._id,
            batchNo: batch.batchNo,
            movementType: STOCK_MOVEMENT_TYPES.PURCHASE_RECEIPT,
            quantity: inputItem.acceptedQuantity,
            quantityDelta: inputItem.acceptedQuantity,
            previousStock,
            updatedStock: updatedProduct.totalStock,
            reason: `Goods receipt for ${po.poNumber}`,
            notes,
            referenceType: "Purchase",
            referenceId: grnNumber,
            createdBy: userId
          },
          session
        );
      }

      totalReceivedQuantity += inputItem.receivedQuantity;
      totalAcceptedQuantity += inputItem.acceptedQuantity;
      totalDamagedQuantity += inputItem.damagedQuantity;
      totalAmount = round2(totalAmount + inputItem.acceptedQuantity * poItem.unitCost);

      grnItems.push({
        productId: poItem.productId,
        productName: poItem.productName,
        sku: poItem.sku,
        orderedQuantity: poItem.quantityOrdered,
        previouslyReceivedQuantity,
        receivedQuantity: inputItem.receivedQuantity,
        acceptedQuantity: inputItem.acceptedQuantity,
        damagedQuantity: inputItem.damagedQuantity,
        unitCost: poItem.unitCost,
        batchNo,
        expiryDate
      });
    }

    const allFullyReceived = po.items.every(
      (item) => item.quantityReceived >= item.quantityOrdered
    );
    po.status = allFullyReceived ? PO_STATUS.RECEIVED : PO_STATUS.PARTIALLY_RECEIVED;

    await po.save(session ? { session } : undefined);

    const [createdGrn] = await GoodsReceipt.create(
      [
        {
          grnNumber,
          purchaseOrderId: po._id,
          supplierId: po.supplierId,
          items: grnItems,
          totalReceivedQuantity,
          totalAcceptedQuantity,
          totalDamagedQuantity,
          totalAmount,
          notes,
          receivedBy: userId,
          receiptDate: receiptDate ? new Date(receiptDate) : new Date()
        }
      ],
      session ? { session } : undefined
    );

    if (auditActor) {
      await recordAuditLog({
        actor: auditActor,
        action: "receive",
        module: "goods-receipts",
        recordId: createdGrn._id,
        recordReference: grnNumber,
        summary: "Goods received and inventory updated",
        changes: buildAuditChanges("goods-receipts", {}, {
          grnNumber,
          purchaseOrderId: po._id,
          itemCount: grnItems.length,
          acceptedQuantity: totalAcceptedQuantity,
          damagedQuantity: totalDamagedQuantity,
          totalAmount
        }),
        session
      });
    }

    const notifications = await createNotificationEvent(
      {
        eventKey: `goods-receipt:${createdGrn._id}`,
        type: "goods_receipt",
        title: "Goods receipt recorded",
        message: `${grnNumber} was recorded against purchase order ${po.poNumber}.`,
        recordType: "GoodsReceipt",
        recordId: createdGrn._id,
        recordReference: grnNumber
      },
      session
    );

    return {
      grn: createdGrn,
      purchaseOrder: po,
      notifications
    };
  });
  emitDashboardEvent(DASHBOARD_EVENTS.GOODS_RECEIPTS_CHANGED, result.grn._id);
  emitDashboardEvent(
    DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
    result.purchaseOrder._id
  );
  if (result.grn.totalAcceptedQuantity > 0) {
    emitDashboardEvent(
      DASHBOARD_EVENTS.INVENTORY_CHANGED,
      result.grn._id
    );
  }
  if (auditActor) {
    emitDashboardEvent(DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, result.grn._id);
  }
  emitNotifications(result.notifications);
  const { notifications: _notifications, ...publicResult } = result;
  return publicResult;
};

export const getGrns = async ({
  search = "",
  supplierId = "",
  purchaseOrderId = "",
  page = 1,
  limit = 15
}) => {
  assertDbConnected();

  const filter = {};
  if (supplierId) filter.supplierId = supplierId;
  if (purchaseOrderId) filter.purchaseOrderId = purchaseOrderId;

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    const matchingPos = await PurchaseOrder.find({ poNumber: regex })
      .select("_id")
      .lean();
    filter.$or = [
      { grnNumber: regex },
      { purchaseOrderId: { $in: matchingPos.map((p) => p._id) } }
    ];
  }

  const skip = (page - 1) * limit;

  const [grns, total] = await Promise.all([
    GoodsReceipt.find(filter)
      .populate("purchaseOrderId", "poNumber status")
      .populate("supplierId", "name companyName")
      .populate("receivedBy", "name role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GoodsReceipt.countDocuments(filter)
  ]);

  return {
    grns,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getGrnById = async (id) => {
  assertDbConnected();

  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid GRN ID.");
  }

  const grn = await GoodsReceipt.findById(id)
    .populate("purchaseOrderId", "poNumber status orderDate")
    .populate("supplierId", "name companyName contactPerson phone email gstin")
    .populate("receivedBy", "name email role")
    .lean();

  if (!grn) {
    throw new ApiError(404, "Goods Receipt Note (GRN) not found.");
  }

  return grn;
};
