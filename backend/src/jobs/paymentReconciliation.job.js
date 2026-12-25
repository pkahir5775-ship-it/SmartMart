import { isRazorpayGatewayConfigured } from "../config/env.js";
import { runPaymentReconciliation } from "../services/payments.service.js";

const RECONCILIATION_INTERVAL_MS = 60 * 1000;

let reconciliationTimer;
let activeSweep;

export const runPaymentReconciliationSweep = async (now = new Date()) => {
  if (!isRazorpayGatewayConfigured()) {
    return {
      refundsChecked: 0,
      refundsRetried: 0,
      paymentsExpired: 0,
      paymentsCaptured: 0,
      pendingChecksUnavailable: 0,
      unfinalizedChecksUnavailable: 0
    };
  }
  return runPaymentReconciliation({ now });
};

export const startPaymentReconciliationJob = () => {
  if (reconciliationTimer || !isRazorpayGatewayConfigured()) return;
  const run = () => {
    if (activeSweep) return activeSweep;
    activeSweep = runPaymentReconciliationSweep()
      .catch((error) => {
        console.error(
          "[Payments] Scheduled reconciliation failed:",
          error.name || "Error"
        );
      })
      .finally(() => {
        activeSweep = null;
      });
    return activeSweep;
  };
  void run();
  reconciliationTimer = setInterval(run, RECONCILIATION_INTERVAL_MS);
  reconciliationTimer.unref?.();
};

export const stopPaymentReconciliationJob = async () => {
  if (reconciliationTimer) {
    clearInterval(reconciliationTimer);
    reconciliationTimer = null;
  }
  await activeSweep;
};
