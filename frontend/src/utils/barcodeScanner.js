const MAX_SCANNER_KEY_GAP_MS = 100;
const MAX_SCANNER_ENTER_DELAY_MS = 150;
const MIN_SCANNER_BARCODE_LENGTH = 4;
const MAX_SCANNER_BARCODE_LENGTH = 64;
export const BARCODE_SCAN_IDLE_TIMEOUT_MS = 125;
const RETRYABLE_DECODE_ERROR_KINDS = new Set([
  "NotFoundException",
  "ChecksumException",
  "FormatException"
]);

export const getBarcodeDecodeErrorKind = (error) =>
  error?.getKind?.() || error?.name || error?.constructor?.name || "UnknownError";

export const isRetryableBarcodeDecodeError = (error) =>
  RETRYABLE_DECODE_ERROR_KINDS.has(getBarcodeDecodeErrorKind(error));

export const createBarcodeScanDeduplicator = (cooldownMs = 1500) => {
  const lastSeenByBarcode = new Map();
  const maxTrackedBarcodes = 256;

  const isNewScan = (barcode, now = Date.now()) => {
    for (const [trackedBarcode, lastSeenAt] of lastSeenByBarcode) {
      if (now >= lastSeenAt && now - lastSeenAt >= cooldownMs) {
        lastSeenByBarcode.delete(trackedBarcode);
      }
    }

    const lastScannedAt = lastSeenByBarcode.get(barcode);
    if (
      lastScannedAt !== undefined &&
      now >= lastScannedAt &&
      now - lastScannedAt < cooldownMs
    ) {
      lastSeenByBarcode.set(barcode, now);
      return false;
    }

    if (lastSeenByBarcode.size >= maxTrackedBarcodes) {
      const oldestBarcode = lastSeenByBarcode.keys().next().value;
      lastSeenByBarcode.delete(oldestBarcode);
    }
    lastSeenByBarcode.set(barcode, now);
    return true;
  };

  isNewScan.reset = () => {
    lastSeenByBarcode.clear();
  };

  return isNewScan;
};

export const getRetailBarcodeFormats = (BarcodeFormat) => [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.CODABAR,
  BarcodeFormat.ITF,
  BarcodeFormat.RSS_14,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.PDF_417,
  BarcodeFormat.AZTEC
];

export const createBarcodeLookupCoordinator = (lookupProduct) => {
  const inFlightLookups = new Map();

  return (barcode) => {
    const pendingLookup = inFlightLookups.get(barcode);
    if (pendingLookup) return pendingLookup;

    const request = Promise.resolve()
      .then(() => lookupProduct(barcode))
      .finally(() => {
        if (inFlightLookups.get(barcode) === request) {
          inFlightLookups.delete(barcode);
        }
      });

    inFlightLookups.set(barcode, request);
    return request;
  };
};

export const stopCameraStream = (controls, videoElement) => {
  const stream = videoElement?.srcObject;
  try {
    controls?.stop();
  } finally {
    const tracks =
      (stream || videoElement?.srcObject)?.getTracks?.() || [];
    tracks.forEach((track) => track.stop());
    if (videoElement) videoElement.srcObject = null;
  }
};

const getInputSnapshot = (target) => {
  if (!["INPUT", "TEXTAREA"].includes(target?.tagName)) return null;
  return {
    target,
    value: target.value,
    selectionStart: target.selectionStart,
    selectionEnd: target.selectionEnd
  };
};

export const createBarcodeScanDetector = () => {
  let candidate = null;

  const reset = () => {
    candidate = null;
  };

  const handleKeyDown = (event) => {
    if (
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.repeat ||
      event.target?.isContentEditable
    ) {
      reset();
      return null;
    }

    const timeStamp = Number.isFinite(event.timeStamp)
      ? event.timeStamp
      : Date.now();

    if (event.key === "Enter" || event.key === "Tab") {
      const current = candidate;
      reset();
      if (
        !current ||
        current.target !== event.target ||
        timeStamp - current.lastKeyAt > MAX_SCANNER_ENTER_DELAY_MS ||
        current.value.length < MIN_SCANNER_BARCODE_LENGTH ||
        current.value.length > MAX_SCANNER_BARCODE_LENGTH
      ) {
        return null;
      }
      return {
        barcode: current.value,
        inputSnapshot: current.inputSnapshot
      };
    }

    if (event.key === "Shift") return null;
    if (event.key.length !== 1 || /\s/.test(event.key)) {
      reset();
      return null;
    }

    if (
      candidate &&
      (candidate.target !== event.target ||
        timeStamp < candidate.lastKeyAt ||
        timeStamp - candidate.lastKeyAt > MAX_SCANNER_KEY_GAP_MS)
    ) {
      reset();
    }

    if (!candidate) {
      candidate = {
        value: event.key,
        lastKeyAt: timeStamp,
        target: event.target,
        inputSnapshot: getInputSnapshot(event.target)
      };
      return null;
    }

    candidate.value += event.key;
    candidate.lastKeyAt = timeStamp;
    if (candidate.value.length > MAX_SCANNER_BARCODE_LENGTH) reset();
    return null;
  };

  const flush = (timeStamp) => {
    const current = candidate;
    reset();
    const completedAt =
      timeStamp ?? current?.lastKeyAt + MAX_SCANNER_KEY_GAP_MS + 1;
    if (
      !current ||
      completedAt < current.lastKeyAt ||
      completedAt - current.lastKeyAt > MAX_SCANNER_ENTER_DELAY_MS ||
      current.value.length < MIN_SCANNER_BARCODE_LENGTH ||
      current.value.length > MAX_SCANNER_BARCODE_LENGTH
    ) {
      return null;
    }

    return {
      barcode: current.value,
      inputSnapshot: current.inputSnapshot
    };
  };

  return { handleKeyDown, flush, reset };
};

export const restoreScannedInput = (inputSnapshot) => {
  if (!inputSnapshot) return;
  const { target, value, selectionStart, selectionEnd } = inputSnapshot;
  if (target.value === value) return;

  const valueSetter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(target),
    "value"
  )?.set;
  if (valueSetter) {
    valueSetter.call(target, value);
  } else {
    target.value = value;
  }

  const nonTextInputTypes = new Set([
    "date",
    "datetime-local",
    "month",
    "number",
    "range",
    "time",
    "week"
  ]);
  if (
    typeof target.setSelectionRange === "function" &&
    !nonTextInputTypes.has(target.type)
  ) {
    target.setSelectionRange(selectionStart, selectionEnd);
  }
  target.dispatchEvent(new Event("input", { bubbles: true }));
};

export const lookupAndAddScannedProduct = async ({
  barcode,
  lookupProduct,
  addProduct,
  canAdd = () => true
}) => {
  if (!canAdd()) {
    throw new Error("Wait for checkout to finish before scanning another product.");
  }

  let response;
  try {
    response = await lookupProduct(barcode);
  } catch (error) {
    if (error.response?.status === 404 || error.status === 404) {
      throw new Error(`Product not found for barcode ${barcode}.`, {
        cause: error
      });
    }
    throw error;
  }

  if (!canAdd()) {
    throw new Error("Wait for checkout to finish before scanning another product.");
  }

  const product = response.data?.product;
  if (!product) {
    throw new Error(`Product not found for barcode ${barcode}.`);
  }

  const result = addProduct(product);
  if (!result.ok) throw new Error(result.message);
  return product;
};
