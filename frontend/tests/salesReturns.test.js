import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateReturnPreview,
  getRemainingReturnableQuantity,
  getDefaultReturnBatchSelections,
  isReturnBatchSelectionValid,
  isValidReturnQuantity
} from "../src/utils/salesReturnCalculations.js";

const savedLine = {
  quantity: 3,
  returnedQuantity: 0,
  lineSubtotal: 100,
  lineDiscount: 10,
  taxableAmount: 90,
  lineTotal: 106.2,
  taxBreakdown: {
    taxType: "intrastate",
    cgstAmount: 2.7,
    sgstAmount: 2.7,
    totalTax: 5.4
  }
};

test("return preview proportionally uses saved historical sale values", () => {
  assert.deepEqual(calculateReturnPreview(savedLine, 1), {
    quantity: 1,
    subtotalAmount: 33.33,
    discountAmount: 3.33,
    taxableAmount: 30,
    taxTotal: 1.8,
    refundAmount: 35.4
  });
});

test("partial return preview allocates final rounding cents across repeated returns", () => {
  const firstReturn = calculateReturnPreview(savedLine, 1);
  const secondReturn = calculateReturnPreview(
    { ...savedLine, returnedQuantity: 1 },
    1
  );
  const finalReturn = calculateReturnPreview(
    { ...savedLine, returnedQuantity: 2 },
    1
  );

  assert.equal(
    Math.round(
      (firstReturn.refundAmount +
        secondReturn.refundAmount +
        finalReturn.refundAmount) *
        100
    ) / 100,
    savedLine.lineTotal
  );
  assert.equal(
    Math.round(
      (firstReturn.discountAmount +
        secondReturn.discountAmount +
        finalReturn.discountAmount) *
        100
    ) / 100,
    savedLine.lineDiscount
  );
});

test("return preview rejects zero, fractional, and over-return quantities", () => {
  assert.throws(() => calculateReturnPreview(savedLine, 0), RangeError);
  assert.throws(() => calculateReturnPreview(savedLine, 1.5), RangeError);
  assert.throws(
    () =>
      calculateReturnPreview(
        { ...savedLine, returnedQuantity: 2 },
        2
      ),
    /remaining eligible quantity/
  );
});

test("return quantity remains valid for partial and later returns only within the remainder", () => {
  assert.equal(getRemainingReturnableQuantity(savedLine), 3);
  assert.equal(isValidReturnQuantity(1, 3), true);
  assert.equal(isValidReturnQuantity(3, 3), true);
  assert.equal(
    getRemainingReturnableQuantity({ ...savedLine, returnedQuantity: 2 }),
    1
  );
  assert.equal(
    isValidReturnQuantity(
      1,
      getRemainingReturnableQuantity({ ...savedLine, returnedQuantity: 2 })
    ),
    true
  );
});

test("return quantity rejects zero, negative, fractional, empty, and over-remaining values", () => {
  for (const quantity of [0, -1, 1.5, "", 4, "invalid"]) {
    assert.equal(isValidReturnQuantity(quantity, 3), false, String(quantity));
  }
});

test("return batch selection defaults only to known or unambiguous existing batches", () => {
  const items = [
    {
      defaultReturnBatchId: "known-batch",
      returnBatchOptions: [{ _id: "known-batch" }]
    },
    { returnBatchOptions: [{ _id: "single-batch" }] },
    { returnBatchOptions: [{ _id: "first" }, { _id: "second" }] },
    { returnBatchOptions: [] }
  ];

  assert.deepEqual(getDefaultReturnBatchSelections(items), {
    0: "known-batch",
    1: "single-batch",
    2: "",
    3: ""
  });
  assert.equal(isReturnBatchSelectionValid(items[0], "known-batch"), true);
  assert.equal(isReturnBatchSelectionValid(items[2], "unknown"), false);
  assert.equal(isReturnBatchSelectionValid(items[3], ""), false);
});
