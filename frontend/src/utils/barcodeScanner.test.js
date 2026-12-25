import assert from "node:assert/strict";
import test from "node:test";
import { BarcodeFormat, BitArray, EAN13Reader } from "@zxing/library";
import {
  createBarcodeLookupCoordinator,
  createBarcodeScanDeduplicator,
  createBarcodeScanDetector,
  getBarcodeDecodeErrorKind,
  getRetailBarcodeFormats,
  isRetryableBarcodeDecodeError,
  lookupAndAddScannedProduct,
  stopCameraStream
} from "./barcodeScanner.js";

const testStorage = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => testStorage.get(key) ?? null,
    setItem: (key, value) => testStorage.set(key, value),
    removeItem: (key) => testStorage.delete(key)
  }
};
const { usePosCartStore } = await import("../store/usePosCartStore.js");

const createProduct = ({
  _id,
  name,
  availableStock = 5,
  sellingPrice = 10
}) => ({
  _id,
  name,
  sku: _id,
  barcode: `BC-${_id}`,
  sellingPrice,
  gstRate: 0,
  unit: "pcs",
  isActive: true,
  availableStock
});

const resetCart = () => usePosCartStore.setState({ items: [], discount: null });

const createEan13Row = (digits) => {
  const leftPatterns = [
    "0001101", "0011001", "0010011", "0111101", "0100011",
    "0110001", "0101111", "0111011", "0110111", "0001011"
  ];
  const leftGPatterns = [
    "0100111", "0110011", "0011011", "0100001", "0011101",
    "0111001", "0000101", "0010001", "0001001", "0010111"
  ];
  const rightPatterns = [
    "1110010", "1100110", "1101100", "1000010", "1011100",
    "1001110", "1010000", "1000100", "1001000", "1110100"
  ];
  const parity = [
    "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
    "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"
  ][Number(digits[0])];
  let pattern = "0000000000" + "101";

  for (let index = 1; index <= 6; index += 1) {
    const patterns =
      parity[index - 1] === "L" ? leftPatterns : leftGPatterns;
    pattern += patterns[Number(digits[index])];
  }
  pattern += "01010";
  for (let index = 7; index <= 12; index += 1) {
    pattern += rightPatterns[Number(digits[index])];
  }
  pattern += "101" + "0000000000";

  const row = new BitArray();
  for (const bit of pattern) row.appendBit(bit === "1");
  return row;
};

test("ZXing decodes and passes the provided EAN-13 sample to the cart unchanged", async () => {
  resetCart();
  const barcode = "2900000000728";
  const result = new EAN13Reader().decodeRow(0, createEan13Row(barcode));
  const product = {
    ...createProduct({ _id: "ean13-sample", name: "Sample product" }),
    barcode
  };
  let lookedUpBarcode;

  assert.equal(result.getText(), barcode);
  assert.equal(result.getBarcodeFormat(), BarcodeFormat.EAN_13);
  await lookupAndAddScannedProduct({
    barcode: result.getText(),
    lookupProduct: async (value) => {
      lookedUpBarcode = value;
      return { data: { product } };
    },
    addProduct: usePosCartStore.getState().addProduct
  });
  assert.equal(lookedUpBarcode, barcode);
  assert.equal(usePosCartStore.getState().items[0].productId, "ean13-sample");
  resetCart();
});

test("detects fast scanner characters followed by Enter and consumes only once", () => {
  const detector = createBarcodeScanDetector();
  const target = { tagName: "BODY" };
  const barcode = "89012345";

  for (const [index, character] of [...barcode].entries()) {
    assert.equal(
      detector.handleKeyDown({
        key: character,
        timeStamp: index * 10,
        target
      }),
      null
    );
  }

  assert.deepEqual(
    detector.handleKeyDown({ key: "Enter", timeStamp: 85, target }),
    { barcode, inputSnapshot: null }
  );
  assert.equal(detector.handleKeyDown({ key: "Enter", timeStamp: 90, target }), null);
});

test("USB scanner accepts Tab suffixes and barcode scans without a suffix", () => {
  const tabDetector = createBarcodeScanDetector();
  const target = { tagName: "BODY" };
  const barcode = "8901234567890";
  for (const [index, character] of [...barcode].entries()) {
    tabDetector.handleKeyDown({
      key: character,
      timeStamp: index * 8,
      target
    });
  }
  assert.equal(
    tabDetector.handleKeyDown({
      key: "Tab",
      timeStamp: barcode.length * 8,
      target
    }).barcode,
    barcode
  );

  const suffixlessDetector = createBarcodeScanDetector();
  for (const [index, character] of [...barcode].entries()) {
    suffixlessDetector.handleKeyDown({
      key: character,
      timeStamp: index * 8,
      target
    });
  }
  assert.equal(suffixlessDetector.flush().barcode, barcode);
  assert.equal(suffixlessDetector.flush(), null);
});

test("does not classify ordinary slower typing as a scanner input", () => {
  const detector = createBarcodeScanDetector();
  const target = { tagName: "INPUT", value: "" };
  let timeStamp = 0;

  for (const character of "Milk1234") {
    detector.handleKeyDown({ key: character, timeStamp, target });
    timeStamp += 120;
  }

  assert.equal(detector.handleKeyDown({ key: "Enter", timeStamp, target }), null);
});

test("duplicate concurrent barcode lookups share one request", async () => {
  let lookupCount = 0;
  const coordinator = createBarcodeLookupCoordinator(async (barcode) => {
    lookupCount += 1;
    return { data: { barcode } };
  });

  const first = coordinator("89012345");
  const duplicate = coordinator("89012345");
  assert.equal(first, duplicate);
  assert.deepEqual(await first, { data: { barcode: "89012345" } });
  assert.equal(lookupCount, 1);
  assert.deepEqual(await coordinator("89012345"), {
    data: { barcode: "89012345" }
  });
  assert.equal(lookupCount, 2);
});

test("records the focused input value so a scan does not pollute manual search or cart fields", () => {
  const detector = createBarcodeScanDetector();
  const target = {
    tagName: "INPUT",
    type: "search",
    value: "tea",
    selectionStart: 3,
    selectionEnd: 3
  };
  let timeStamp = 0;

  for (const character of "123456") {
    detector.handleKeyDown({ key: character, timeStamp, target });
    timeStamp += 5;
  }

  const result = detector.handleKeyDown({ key: "Enter", timeStamp, target });
  assert.equal(result.barcode, "123456");
  assert.equal(result.inputSnapshot.value, "tea");
});

test("manual and repeated scanned products use the same checkout cart", async () => {
  resetCart();
  const firstProduct = createProduct({ _id: "product-1", name: "Milk" });
  const secondProduct = createProduct({ _id: "product-2", name: "Bread" });
  const addProduct = usePosCartStore.getState().addProduct;

  assert.equal(addProduct(firstProduct).ok, true);
  await lookupAndAddScannedProduct({
    barcode: firstProduct.barcode,
    lookupProduct: async (barcode) => ({
      data: { product: barcode === firstProduct.barcode ? firstProduct : null }
    }),
    addProduct
  });
  await lookupAndAddScannedProduct({
    barcode: firstProduct.barcode,
    lookupProduct: async () => ({ data: { product: firstProduct } }),
    addProduct
  });
  assert.equal(addProduct(secondProduct).ok, true);

  const { items } = usePosCartStore.getState();
  assert.deepEqual(
    items.map(({ productId, quantity }) => ({ productId, quantity })),
    [
      { productId: "product-1", quantity: 3 },
      { productId: "product-2", quantity: 1 }
    ]
  );
  resetCart();
});

test("five rapid scans of one product share lookup and increment cart quantity", async () => {
  resetCart();
  const product = createProduct({ _id: "rapid-product", name: "Milk" });
  let lookupCount = 0;
  const lookupProduct = createBarcodeLookupCoordinator(async () => {
    lookupCount += 1;
    await Promise.resolve();
    return { data: { product } };
  });

  await Promise.all(
    Array.from({ length: 5 }, () =>
      lookupAndAddScannedProduct({
        barcode: product.barcode,
        lookupProduct,
        addProduct: usePosCartStore.getState().addProduct
      })
    )
  );

  assert.equal(lookupCount, 1);
  assert.equal(usePosCartStore.getState().items[0].quantity, 5);
  resetCart();
});

test("ten rapid scans of different products all reach the cart", async () => {
  resetCart();
  const products = Array.from({ length: 10 }, (_, index) =>
    createProduct({
      _id: `rapid-product-${index}`,
      name: `Product ${index}`
    })
  );
  const productsByBarcode = new Map(
    products.map((product) => [product.barcode, product])
  );
  const lookupProduct = createBarcodeLookupCoordinator(async (barcode) => {
    const delay = Number(barcode.at(-1)) % 3;
    await new Promise((resolve) => setTimeout(resolve, delay));
    return { data: { product: productsByBarcode.get(barcode) } };
  });

  await Promise.all(
    products.map((product) =>
      lookupAndAddScannedProduct({
        barcode: product.barcode,
        lookupProduct,
        addProduct: usePosCartStore.getState().addProduct
      })
    )
  );

  assert.equal(usePosCartStore.getState().items.length, 10);
  assert.deepEqual(
    usePosCartStore.getState().items.map((item) => item.quantity),
    Array(10).fill(1)
  );
  resetCart();
});

test("unknown barcodes and unavailable stock produce errors without changing the cart", async () => {
  resetCart();
  const addProduct = usePosCartStore.getState().addProduct;

  await assert.rejects(
    lookupAndAddScannedProduct({
      barcode: "missing",
      lookupProduct: async () => ({ data: { product: null } }),
      addProduct
    }),
    /Product not found/
  );

  await assert.rejects(
    lookupAndAddScannedProduct({
      barcode: "out-of-stock",
      lookupProduct: async () => ({
        data: {
          product: createProduct({
            _id: "product-3",
            name: "Out of stock",
            availableStock: 0
          })
        }
      }),
      addProduct
    }),
    /out of stock/
  );
  assert.equal(usePosCartStore.getState().items.length, 0);
});

test("barcode lookup reports API 404 responses as Product not found", async () => {
  const error = new Error("Request failed");
  error.response = { status: 404 };

  await assert.rejects(
    lookupAndAddScannedProduct({
      barcode: "00001234",
      lookupProduct: async () => {
        throw error;
      },
      addProduct: usePosCartStore.getState().addProduct
    }),
    /Product not found for barcode 00001234/
  );

  const normalizedError = new Error("Request failed");
  normalizedError.status = 404;
  await assert.rejects(
    lookupAndAddScannedProduct({
      barcode: "00001234",
      lookupProduct: async () => {
        throw normalizedError;
      },
      addProduct: usePosCartStore.getState().addProduct
    }),
    /Product not found for barcode 00001234/
  );
});

test("barcode lookup preserves leading zeros in the exact scanned string", async () => {
  resetCart();
  const barcode = "0000123456789";
  const product = { ...createProduct({ _id: "zero-barcode", name: "Retail item" }), barcode };
  let lookedUpBarcode;

  const result = await lookupAndAddScannedProduct({
    barcode,
    lookupProduct: async (value) => {
      lookedUpBarcode = value;
      return { data: { product } };
    },
    addProduct: usePosCartStore.getState().addProduct
  });

  assert.equal(lookedUpBarcode, "0000123456789");
  assert.equal(result.barcode, "0000123456789");
  assert.equal(usePosCartStore.getState().items[0].productId, "zero-barcode");
  resetCart();
});

test("barcode format configuration includes all required retail formats", () => {
  assert.deepEqual(
    getRetailBarcodeFormats(BarcodeFormat).map(
      (format) => BarcodeFormat[format]
    ),
    [
      "EAN_13",
      "EAN_8",
      "UPC_A",
      "UPC_E",
      "CODE_128",
      "CODE_39",
      "CODE_93",
      "CODABAR",
      "ITF",
      "RSS_14",
      "QR_CODE",
      "DATA_MATRIX",
      "PDF_417",
      "AZTEC"
    ]
  );
});

test("classifies per-frame ZXing decode failures as retryable but fatal errors separately", () => {
  for (const kind of [
    "NotFoundException",
    "ChecksumException",
    "FormatException"
  ]) {
    const error = { getKind: () => kind };
    assert.equal(getBarcodeDecodeErrorKind(error), kind);
    assert.equal(isRetryableBarcodeDecodeError(error), true);
  }

  const fatalError = new Error("Camera decode loop failed.");
  assert.equal(isRetryableBarcodeDecodeError(fatalError), false);
});

test("camera scanner suppresses continuous repeated detections but allows a later rescan", () => {
  const isNewScan = createBarcodeScanDeduplicator(1500);

  assert.equal(isNewScan("89012345", 1000), true);
  assert.equal(isNewScan("89012345", 1800), false);
  assert.equal(isNewScan("89012345", 2600), false);
  assert.equal(isNewScan("89012345", 4200), true);
  assert.equal(isNewScan("89012346", 4300), true);
});

test("camera scanner can re-arm the same barcode as soon as its disappearance is detected", () => {
  const isNewScan = createBarcodeScanDeduplicator(1500);

  assert.equal(isNewScan("2900000000728", 1000), true);
  assert.equal(isNewScan("2900000000728", 1100), false);
  isNewScan.reset();
  assert.equal(isNewScan("2900000000728", 1200), true);
});

test("camera deduplicates each visible barcode when detections alternate", () => {
  const isNewScan = createBarcodeScanDeduplicator(1500);

  assert.equal(isNewScan("barcode-a", 1000), true);
  assert.equal(isNewScan("barcode-b", 1100), true);
  assert.equal(isNewScan("barcode-a", 1200), false);
  assert.equal(isNewScan("barcode-b", 1300), false);
  isNewScan.reset();
  assert.equal(isNewScan("barcode-a", 1400), true);
});

test("camera cleanup stops scanner controls and all media tracks", () => {
  let controlStopped = false;
  let firstTrackStopped = false;
  let secondTrackStopped = false;
  const videoElement = {
    srcObject: {
      getTracks: () => [
        { stop: () => { firstTrackStopped = true; } },
        { stop: () => { secondTrackStopped = true; } }
      ]
    }
  };

  stopCameraStream({ stop: () => { controlStopped = true; } }, videoElement);

  assert.equal(controlStopped, true);
  assert.equal(firstTrackStopped, true);
  assert.equal(secondTrackStopped, true);
  assert.equal(videoElement.srcObject, null);
});
