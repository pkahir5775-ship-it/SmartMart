const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const allocatedAmount = (amount, quantity, purchasedQuantity) =>
  round2((amount * quantity) / purchasedQuantity);

export const getDefaultReturnBatchSelections = (items = []) =>
  Object.fromEntries(
    items.map((item, index) => {
      const batchId =
        item.defaultReturnBatchId ||
        (item.returnBatchOptions?.length === 1
          ? item.returnBatchOptions[0]._id
          : "");
      return [index, batchId ? String(batchId) : ""];
    })
  );

export const isReturnBatchSelectionValid = (item, batchId) =>
  Boolean(
    batchId &&
      item.returnBatchOptions?.some(
        (batch) => String(batch._id) === String(batchId)
      )
  );

export const getRemainingReturnableQuantity = (saleItem) => {
  const quantity = Number(saleItem.quantity);
  const returnedQuantity =
    saleItem.returnedQuantity == null ? 0 : Number(saleItem.returnedQuantity);
  if (
    !Number.isSafeInteger(quantity) ||
    quantity <= 0 ||
    !Number.isSafeInteger(returnedQuantity) ||
    returnedQuantity < 0
  ) {
    return 0;
  }
  return Math.max(0, quantity - returnedQuantity);
};

export const isValidReturnQuantity = (quantity, remainingQuantity) =>
  Number.isSafeInteger(Number(quantity)) &&
  Number(quantity) > 0 &&
  Number(quantity) <= remainingQuantity;

export const calculateReturnPreview = (saleItem, returnQuantity) => {
  const purchasedQuantity = Number(saleItem.quantity);
  const previousReturnedQuantity = Number(saleItem.returnedQuantity) || 0;
  if (
    !Number.isSafeInteger(purchasedQuantity) ||
    purchasedQuantity <= 0 ||
    !Number.isSafeInteger(returnQuantity) ||
    returnQuantity <= 0 ||
    previousReturnedQuantity + returnQuantity > purchasedQuantity
  ) {
    throw new RangeError("Return quantity exceeds the remaining eligible quantity.");
  }

  const nextReturnedQuantity = previousReturnedQuantity + returnQuantity;
  const difference = (amount) =>
    round2(
      allocatedAmount(amount, nextReturnedQuantity, purchasedQuantity) -
        allocatedAmount(amount, previousReturnedQuantity, purchasedQuantity)
    );
  const tax = saleItem.taxBreakdown || {};

  return {
    quantity: returnQuantity,
    subtotalAmount: difference(saleItem.lineSubtotal),
    discountAmount: difference(saleItem.lineDiscount),
    taxableAmount: difference(saleItem.taxableAmount),
    taxTotal: difference(tax.totalTax),
    refundAmount: difference(saleItem.lineTotal)
  };
};
