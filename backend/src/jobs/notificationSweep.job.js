import { env } from "../config/env.js";
import { BATCH_STATUS } from "../constants/orderStatus.js";
import { InventoryBatch } from "../models/InventoryBatch.js";
import { Product } from "../models/Product.js";
import {
  createAndEmitNotificationEvent
} from "../services/notification.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export const runNotificationSweep = async (now = new Date()) => {
  const [lowStockProducts, expiringBatches] = await Promise.all([
    Product.find({
      isActive: true,
      $expr: { $lte: ["$totalStock", "$minStockLevel"] }
    })
      .select("_id name sku totalStock minStockLevel")
      .lean(),
    InventoryBatch.find({
      quantity: { $gt: 0 },
      status: BATCH_STATUS.ACTIVE,
      expiryDate: {
        $gt: now,
        $lte: new Date(now.getTime() + env.expiryAlertDays * DAY_MS)
      }
    })
      .populate("productId", "name sku isActive")
      .select("_id productId batchNo quantity expiryDate")
      .lean()
  ]);

  let createdCount = 0;
  for (const product of lowStockProducts) {
    const notifications = await createAndEmitNotificationEvent({
      eventKey: `low-stock:existing:${product._id}:${product.minStockLevel}`,
      type: "low_stock",
      title: product.totalStock <= 0 ? "Product out of stock" : "Low stock alert",
      message: `${product.name} (${product.sku}) has ${product.totalStock} units; threshold is ${product.minStockLevel}.`,
      recordType: "Product",
      recordId: product._id,
      recordReference: product.sku
    });
    createdCount += notifications.length;
  }

  for (const batch of expiringBatches) {
    const product = batch.productId;
    if (!product?.isActive) continue;
    const expiryDay = new Date(batch.expiryDate).toISOString().slice(0, 10);
    const notifications = await createAndEmitNotificationEvent({
      eventKey: `expiry:${batch._id}:${expiryDay}`,
      type: "expiry",
      title: "Product expiry alert",
      message: `${product.name} (${product.sku}), batch ${batch.batchNo}, expires on ${expiryDay}.`,
      recordType: "InventoryBatch",
      recordId: batch._id,
      recordReference: batch.batchNo
    });
    createdCount += notifications.length;
  }
  return { createdCount, lowStockProducts: lowStockProducts.length, expiringBatches: expiringBatches.length };
};

let sweepTimer;

export const startNotificationSweepJob = () => {
  if (sweepTimer) return;
  const run = () =>
    runNotificationSweep().catch((error) => {
      console.error("[Notifications] Scheduled alert sweep failed:", error.name || "Error");
    });
  void run();
  sweepTimer = setInterval(run, DAY_MS);
  sweepTimer.unref?.();
};
