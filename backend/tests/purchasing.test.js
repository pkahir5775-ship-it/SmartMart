import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/constants/roles.js";
import { PO_STATUS } from "../src/constants/orderStatus.js";
import { User } from "../src/models/User.js";
import { Supplier } from "../src/models/Supplier.js";
import { PurchaseOrder } from "../src/models/PurchaseOrder.js";
import { GoodsReceipt } from "../src/models/GoodsReceipt.js";
import { createSupplierSchema } from "../src/validators/supplier.validator.js";
import { createPurchaseOrderSchema } from "../src/validators/purchase.validator.js";
import { createGrnSchema } from "../src/validators/grn.validator.js";
import app from "../src/app.js";

test("Supplier, PurchaseOrder, and GoodsReceipt models validate schemas", async () => {
  const validSupplier = new Supplier({
    name: "FreshDairy Distributors",
    contactPerson: "Rajesh Kulkarni",
    email: "orders@freshdairy.in",
    phone: "+91 9876543210",
    gstin: "27ABCDE1234F1Z5"
  });
  await validSupplier.validate();

  const emptyPo = new PurchaseOrder({
    poNumber: "PO-20261201-0001",
    supplierId: new mongoose.Types.ObjectId(),
    items: [],
    subtotal: 0,
    taxAmount: 0,
    totalAmount: 0,
    createdBy: new mongoose.Types.ObjectId()
  });
  await assert.rejects(emptyPo.validate(), (err) => Boolean(err.errors.items));

  const validPo = new PurchaseOrder({
    poNumber: "PO-20261201-0001",
    supplierId: new mongoose.Types.ObjectId(),
    status: PO_STATUS.DRAFT,
    items: [
      {
        productId: new mongoose.Types.ObjectId(),
        productName: "Amul Gold 1L",
        sku: "DRY-1001",
        quantityOrdered: 20,
        quantityReceived: 0,
        unitCost: 58,
        taxRate: 0,
        lineSubtotal: 1160,
        lineTax: 0,
        lineTotal: 1160
      }
    ],
    subtotal: 1160,
    taxAmount: 0,
    totalAmount: 1160,
    createdBy: new mongoose.Types.ObjectId()
  });
  await validPo.validate();

  const validGrn = new GoodsReceipt({
    grnNumber: "GRN-20261201-0001",
    purchaseOrderId: validPo._id,
    supplierId: validPo.supplierId,
    items: [
      {
        productId: validPo.items[0].productId,
        productName: "Amul Gold 1L",
        sku: "DRY-1001",
        orderedQuantity: 20,
        previouslyReceivedQuantity: 0,
        receivedQuantity: 10,
        acceptedQuantity: 9,
        damagedQuantity: 1,
        unitCost: 58,
        batchNo: "B-101"
      }
    ],
    totalReceivedQuantity: 10,
    totalAcceptedQuantity: 9,
    totalDamagedQuantity: 1,
    totalAmount: 522,
    receivedBy: new mongoose.Types.ObjectId()
  });
  await validGrn.validate();
});

test("Supplier, PurchaseOrder, and GRN validators enforce business rules", () => {
  const badGstin = createSupplierSchema.safeParse({
    name: "Vendor A",
    contactPerson: "Anil",
    email: "vendor@test.com",
    phone: "9876543210",
    gstin: "INVALID-GST"
  });
  assert.equal(badGstin.success, false);

  const validSup = createSupplierSchema.safeParse({
    name: "Vendor A",
    contactPerson: "Anil",
    email: "vendor@test.com",
    phone: "9876543210",
    gstin: "27ABCDE1234F1Z5"
  });
  assert.equal(validSup.success, true);

  const validPo = createPurchaseOrderSchema.safeParse({
    supplierId: "507f1f77bcf86cd799439011",
    items: [
      {
        productId: "507f1f77bcf86cd799439012",
        quantityOrdered: 10,
        unitCost: 50,
        taxRate: 5
      }
    ]
  });
  assert.equal(validPo.success, true);

  // accepted + damaged !== received must fail
  const mismatchGrn = createGrnSchema.safeParse({
    purchaseOrderId: "507f1f77bcf86cd799439011",
    items: [
      {
        productId: "507f1f77bcf86cd799439012",
        receivedQuantity: 10,
        acceptedQuantity: 8,
        damagedQuantity: 1
      }
    ]
  });
  assert.equal(mismatchGrn.success, false);
});

test("Purchasing HTTP endpoints enforce JWT auth, RBAC, and validation", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_purchasing_tests";

  const cashierToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439032", role: ROLES.CASHIER },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const managerToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439033", role: ROLES.STORE_MANAGER },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const adminToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439034", role: ROLES.ADMIN },
    env.jwtSecret,
    { expiresIn: "1h" }
  );

  const originalFindById = User.findById;
  const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });

  User.findById = async (id) => {
    if (id === "507f1f77bcf86cd799439032") {
      return { _id: id, role: ROLES.CASHIER, isActive: true };
    }
    if (id === "507f1f77bcf86cd799439033") {
      return { _id: id, role: ROLES.STORE_MANAGER, isActive: true };
    }
    if (id === "507f1f77bcf86cd799439034") {
      return { _id: id, role: ROLES.ADMIN, isActive: true };
    }
    return null;
  };

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    // 1. Unauthenticated blocked (401)
    assert.equal((await fetch(`${baseUrl}/suppliers`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/purchase-orders`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/grns`)).status, 401);

    // 2. Cashier blocked from purchasing endpoints (403)
    assert.equal(
      (
        await fetch(`${baseUrl}/suppliers`, {
          headers: { Authorization: `Bearer ${cashierToken}` }
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/purchase-orders`, {
          headers: { Authorization: `Bearer ${cashierToken}` }
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/grns`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${cashierToken}`
          },
          body: JSON.stringify({})
        })
      ).status,
      403
    );

    // 3. StoreManager validation errors return 400
    const badGrn = await fetch(`${baseUrl}/grns`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${managerToken}`
      },
      body: JSON.stringify({
        purchaseOrderId: "507f1f77bcf86cd799439011",
        items: [
          {
            productId: "507f1f77bcf86cd799439012",
            receivedQuantity: 5,
            acceptedQuantity: 2,
            damagedQuantity: 1
          }
        ]
      })
    });
    assert.equal(badGrn.status, 400);

    const managerResend = await fetch(
      `${baseUrl}/purchase-orders/invalid-id/email/resend`,
      { method: "PATCH", headers: { Authorization: `Bearer ${managerToken}` } }
    );
    assert.equal(managerResend.status, 403);
    const adminResend = await fetch(
      `${baseUrl}/purchase-orders/invalid-id/email/resend`,
      { method: "PATCH", headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(adminResend.status, 400);
  } finally {
    User.findById = originalFindById;
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
    await new Promise((resolve) => server.close(resolve));
  }
});
