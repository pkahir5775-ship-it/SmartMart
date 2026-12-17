import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import app from "../src/app.js";
import { Sale } from "../src/models/Sale.js";
import { User } from "../src/models/User.js";
import { generateSaleInvoicePdf } from "../src/services/salesInvoice.service.js";

const cashierId = new mongoose.Types.ObjectId();
const auditorId = new mongoose.Types.ObjectId();
const sale = {
  _id: new mongoose.Types.ObjectId(),
  saleNumber: "SALE-20261210-0001",
  saleDate: new Date("2026-12-10T07:30:00.000Z"),
  status: "completed",
  soldBy: { _id: cashierId, name: "Riya Cashier", role: "Cashier" },
  customerName: "Walk-in Customer",
  customerMobile: "9876543210",
  items: [
    {
      productName: "Saved Cereal",
      sku: "CEREAL-01",
      barcode: "1234567890123",
      quantity: 2,
      unit: "box",
      unitSellingPrice: 125,
      lineSubtotal: 250,
      lineDiscount: 25,
      taxableAmount: 225,
      taxRate: 5,
      taxBreakdown: {
        taxType: "intrastate",
        cgstAmount: 5.63,
        sgstAmount: 5.62,
        igstAmount: null,
        totalTax: 11.25
      },
      lineTotal: 236.25
    }
  ],
  subtotal: 250,
  discount: { type: "fixed", value: 10, amount: 10 },
  coupon: {
    code: "SAVE15",
    description: "Seasonal offer",
    discountType: "percentage",
    discountValue: 6,
    discountAmount: 15
  },
  couponDiscountAmount: 15,
  totalDiscount: 25,
  taxableAmount: 225,
  taxBreakdown: [
    {
      taxRate: 5,
      taxableAmount: 225,
      taxBreakdown: {
        taxType: "intrastate",
        cgstAmount: 5.63,
        sgstAmount: 5.62,
        igstAmount: null,
        totalTax: 11.25
      }
    }
  ],
  taxTotal: 11.25,
  totalAmount: 236.25
};

const extractPdfText = (contents) =>
  [...contents.matchAll(/BT([\s\S]*?)ET/g)]
    .map(([, block]) =>
      [...block.matchAll(/<([0-9a-f]+)>/gi)]
        .map(([, hex]) => Buffer.from(hex, "hex").toString("latin1"))
        .join("")
    )
    .join("\n");

test("invoice PDF uses saved sale, coupon and tax snapshots", async () => {
  const pdf = await generateSaleInvoicePdf(sale);
  const contents = pdf.toString("latin1");
  const textBlocks = extractPdfText(contents);
  assert.equal(contents.startsWith("%PDF-"), true);
  assert.equal(textBlocks.includes("SmartMart"), true);
  assert.equal(textBlocks.includes("SALE-20261210-0001"), true);
  assert.equal(textBlocks.includes("Saved Cereal"), true);
  assert.equal(textBlocks.includes("CEREAL-01"), true);
  assert.equal(textBlocks.includes("Barcode: 1234567890123"), true);
  assert.equal(textBlocks.includes("Discount"), true);
  assert.equal(textBlocks.includes("INR 25.00"), true);
  assert.equal(textBlocks.includes("INR 11.25"), true);
  assert.equal(textBlocks.includes("CGST"), true);
  assert.equal(textBlocks.includes("SGST"), true);
  assert.equal(textBlocks.includes("Taxable amount"), true);
  assert.equal(textBlocks.includes("Coupon SAVE15 (6%)"), true);
  assert.equal(textBlocks.includes("Seasonal offer"), true);
  assert.equal(textBlocks.includes("INR 236.25"), true);
  assert.equal(textBlocks.includes("FINAL TOTAL"), true);
  assert.equal(textBlocks.includes("Riya Cashier"), true);
  const loyaltyPdf = await generateSaleInvoicePdf({
    ...sale,
    loyaltyRedeemedPoints: 5,
    loyaltyRedeemedAmount: 5,
    loyaltyEarnedPoints: 2,
    totalAmount: 231.25
  });
  const loyaltyText = extractPdfText(loyaltyPdf.toString("latin1"));
  assert.equal(loyaltyText.includes("Loyalty points redemption (5)"), true);
  assert.equal(loyaltyText.includes("Loyalty points earned"), true);
  assert.equal(loyaltyText.includes("2 points"), true);
});

test("invoice pagination preserves wrapped items and tax summary on later pages", async () => {
  const manyItems = Array.from({ length: 40 }, (_, index) => ({
    ...sale.items[0],
    productName: `Long historical product name that wraps within the invoice table ${index + 1}`,
    sku: `SAVED-SKU-${index + 1}`
  }));
  const pdf = await generateSaleInvoicePdf({ ...sale, items: manyItems });
  const contents = pdf.toString("latin1");
  assert.ok((contents.match(/\/Type \/Page\b/g) || []).length > 1);
  assert.equal(extractPdfText(contents).includes("SAVED-SKU-40"), true);
  assert.equal(extractPdfText(contents).includes("FINAL TOTAL"), true);
});

const withInvoiceHttpServer = async (callback) => {
  const originals = {
    saleFindById: Sale.findById,
    userFindById: User.findById,
    readyState: Object.getOwnPropertyDescriptor(
      mongoose.connection,
      "readyState"
    ),
    jwtSecret: env.jwtSecret
  };
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  env.jwtSecret = "test_only_jwt_secret_for_sales_invoice";
  User.findById = async (id) => ({
    _id: id,
    name: id.toString() === auditorId.toString() ? "Auditor" : "Riya Cashier",
    role: id.toString() === auditorId.toString() ? "Auditor" : "Cashier",
    isActive: true
  });
  Sale.findById = (id) => ({
    select() {
      return this;
    },
    populate() {
      return this;
    },
    lean: async () => (id === sale._id.toString() ? sale : null)
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/sales`;
  const tokenFor = (subject) =>
    jwt.sign({ sub: subject.toString() }, env.jwtSecret, { expiresIn: "1h" });

  try {
    await callback({ baseUrl, tokenFor });
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    Sale.findById = originals.saleFindById;
    User.findById = originals.userFindById;
    env.jwtSecret = originals.jwtSecret;
    if (originals.readyState) {
      Object.defineProperty(
        mongoose.connection,
        "readyState",
        originals.readyState
      );
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("invoice download requires POS authorization and returns a PDF attachment", async () => {
  await withInvoiceHttpServer(async ({ baseUrl, tokenFor }) => {
    const response = await fetch(`${baseUrl}/${sale._id}/invoice`, {
      headers: { Authorization: `Bearer ${tokenFor(cashierId)}` }
    });
    const pdf = Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/pdf");
    assert.match(
      response.headers.get("content-disposition"),
      /attachment; filename="Invoice-SALE-20261210-0001\.pdf"/
    );
    assert.equal(pdf.toString("latin1").startsWith("%PDF-"), true);

    const denied = await fetch(`${baseUrl}/${sale._id}/invoice`, {
      headers: { Authorization: `Bearer ${tokenFor(auditorId)}` }
    });
    assert.equal(denied.status, 403);
  });
});

test("invoice endpoint rejects non-completed sales", async () => {
  const originalStatus = sale.status;
  sale.status = "void";
  try {
    await withInvoiceHttpServer(async ({ baseUrl, tokenFor }) => {
      const response = await fetch(`${baseUrl}/${sale._id}/invoice`, {
        headers: { Authorization: `Bearer ${tokenFor(cashierId)}` }
      });
      assert.equal(response.status, 409);
    });
  } finally {
    sale.status = originalStatus;
  }
});
