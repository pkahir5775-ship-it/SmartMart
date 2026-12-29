import { describePurchaseOrderEmailFailure } from "../services/purchaseOrderEmail.service.js";
import { processPendingPurchaseOrderEmails } from "../services/purchase.service.js";

const DELIVERY_SWEEP_INTERVAL_MS = 5_000;

let deliveryTimer;
let activeSweep;

export const runPurchaseOrderEmailDeliverySweep = async () =>
  processPendingPurchaseOrderEmails();

export const startPurchaseOrderEmailDeliveryJob = () => {
  if (deliveryTimer) return;

  const run = () => {
    if (activeSweep) return activeSweep;
    activeSweep = runPurchaseOrderEmailDeliverySweep()
      .catch((error) => {
        const { diagnostic } = describePurchaseOrderEmailFailure(error);
        const errorName =
          typeof error?.name === "string" &&
          /^[A-Za-z0-9_]{1,64}$/.test(error.name)
            ? error.name
            : "Error";
        console.error("[PurchaseOrderEmail] Durable delivery sweep failed", {
          errorName,
          diagnostic
        });
      })
      .finally(() => {
        activeSweep = null;
      });
    return activeSweep;
  };

  void run();
  deliveryTimer = setInterval(run, DELIVERY_SWEEP_INTERVAL_MS);
  deliveryTimer.unref?.();
  console.info("[PurchaseOrderEmail] Durable delivery worker started", {
    intervalMs: DELIVERY_SWEEP_INTERVAL_MS
  });
};

export const stopPurchaseOrderEmailDeliveryJob = async () => {
  if (deliveryTimer) {
    clearInterval(deliveryTimer);
    deliveryTimer = null;
  }
  await activeSweep;
};
