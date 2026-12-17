import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { Coupon } from "../src/models/Coupon.js";
import { CouponRedemption } from "../src/models/CouponRedemption.js";
import {
  getCouponRedemptionAnalytics,
  getCouponRedemptions
} from "../src/services/couponRedemption.service.js";
import {
  couponRedemptionAnalyticsQuerySchema,
  couponRedemptionQuerySchema
} from "../src/validators/couponRedemption.validator.js";

const couponId = new mongoose.Types.ObjectId();
const secondCouponId = new mongoose.Types.ObjectId();

const redemptions = [
  {
    _id: new mongoose.Types.ObjectId(),
    couponId,
    couponCode: "SAVE10",
    saleId: new mongoose.Types.ObjectId(),
    saleNumber: "SALE-20261211-0001",
    subtotal: 200,
    discountAmount: 20,
    customerId: new mongoose.Types.ObjectId(),
    customerName: "Asha Sharma",
    cashierId: new mongoose.Types.ObjectId(),
    cashierName: "Cashier One",
    redeemedAt: new Date("2026-12-11T10:00:00.000Z")
  },
  {
    _id: new mongoose.Types.ObjectId(),
    couponId,
    couponCode: "SAVE10",
    saleId: new mongoose.Types.ObjectId(),
    saleNumber: "SALE-20261211-0002",
    subtotal: 100,
    discountAmount: 10,
    customerId: null,
    customerName: "",
    cashierId: new mongoose.Types.ObjectId(),
    cashierName: "Cashier Two",
    redeemedAt: new Date("2026-12-11T11:00:00.000Z")
  }
];

test("coupon redemption query validation accepts filters and rejects invalid ranges", () => {
  const parsed = couponRedemptionQuerySchema.safeParse({
    couponCode: "save10",
    saleNumber: "SALE-20261211",
    cashier: "Cashier",
    customer: "Asha",
    dateFrom: "2026-12-01",
    dateTo: "2026-12-31",
    page: "2",
    limit: "10"
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.page, 2);
  assert.equal(parsed.data.limit, 10);
  assert.equal(
    couponRedemptionQuerySchema.safeParse({
      dateFrom: "2026-12-31",
      dateTo: "2026-12-01"
    }).success,
    false
  );
  assert.equal(
    couponRedemptionAnalyticsQuerySchema.safeParse({
      dateFrom: "2026-12-01",
      dateTo: "2026-12-31"
    }).success,
    true
  );
});

test("coupon redemption model is immutable", async () => {
  const redemption = new CouponRedemption({
    couponId,
    couponCode: "SAVE10",
    saleId: new mongoose.Types.ObjectId(),
    saleNumber: "SALE-20261211-0001",
    subtotal: 100,
    discountAmount: 10,
    cashierId: new mongoose.Types.ObjectId(),
    cashierName: "Cashier One",
    redeemedAt: new Date()
  });
  await redemption.validate();
  redemption.isNew = false;
  await assert.rejects(redemption.save(), /immutable/i);
  await assert.rejects(CouponRedemption.deleteMany({}), /immutable/i);
});

test("coupon redemption history applies filters and server pagination", async () => {
  const originals = {
    find: CouponRedemption.find,
    countDocuments: CouponRedemption.countDocuments,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  CouponRedemption.find = (filter) => ({
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    lean: async () =>
      redemptions.filter((redemption) => {
        if (filter.couponCode && redemption.couponCode !== filter.couponCode) {
          return false;
        }
        if (
          filter.cashierName &&
          !filter.cashierName.test(redemption.cashierName)
        ) {
          return false;
        }
        if (
          filter.customerName &&
          !filter.customerName.test(redemption.customerName)
        ) {
          return false;
        }
        if (
          filter.saleNumber &&
          !filter.saleNumber.test(redemption.saleNumber)
        ) {
          return false;
        }
        if (
          filter.redeemedAt &&
          (redemption.redeemedAt < filter.redeemedAt.$gte ||
            redemption.redeemedAt >= filter.redeemedAt.$lt)
        ) {
          return false;
        }
        return true;
      })
  });
  CouponRedemption.countDocuments = async (filter) =>
    (
      await CouponRedemption.find(filter).sort().skip().limit().lean()
    ).length;

  try {
    const result = await getCouponRedemptions({
      couponCode: "save10",
      cashier: "Cashier One",
      customer: "Asha",
      saleNumber: "0001",
      dateFrom: "2026-12-11",
      dateTo: "2026-12-11",
      page: 1,
      limit: 10
    });
    assert.equal(result.redemptions.length, 1);
    assert.equal(result.redemptions[0].saleNumber, "SALE-20261211-0001");
    assert.deepEqual(result.pagination, {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1
    });
  } finally {
    CouponRedemption.find = originals.find;
    CouponRedemption.countDocuments = originals.countDocuments;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("coupon analytics uses successful redemption records and includes zero-use coupons", async () => {
  const originals = {
    couponFind: Coupon.find,
    couponCountDocuments: Coupon.countDocuments,
    redemptionAggregate: CouponRedemption.aggregate,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Coupon.find = () => ({
    select() {
      return this;
    },
    sort() {
      return this;
    },
    lean: async () => [
      { _id: couponId, code: "SAVE10" },
      { _id: secondCouponId, code: "ZERO" }
    ]
  });
  Coupon.countDocuments = async () => 2;
  CouponRedemption.aggregate = async () => [
    {
      _id: couponId,
      couponCode: "SAVE10",
      redemptionCount: 2,
      totalDiscount: 30
    }
  ];

  try {
    const result = await getCouponRedemptionAnalytics({
      dateFrom: "2026-12-11",
      dateTo: "2026-12-11"
    });
    assert.deepEqual(result.summary, {
      totalCouponsCreated: 2,
      totalRedemptions: 2,
      totalDiscount: 30
    });
    assert.deepEqual(
      result.mostRedeemedCoupons.map(({ couponCode, redemptionCount }) => ({
        couponCode,
        redemptionCount
      })),
      [{ couponCode: "SAVE10", redemptionCount: 2 }]
    );
    assert.deepEqual(
      result.zeroRedemptionCoupons.map(({ couponCode }) => couponCode),
      ["ZERO"]
    );
  } finally {
    Coupon.find = originals.couponFind;
    Coupon.countDocuments = originals.couponCountDocuments;
    CouponRedemption.aggregate = originals.redemptionAggregate;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
