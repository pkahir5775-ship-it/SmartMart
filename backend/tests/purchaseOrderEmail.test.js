import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Counter } from "../src/models/Counter.js";
import { Product } from "../src/models/Product.js";
import { PurchaseOrder } from "../src/models/PurchaseOrder.js";
import { Supplier } from "../src/models/Supplier.js";
import { User } from "../src/models/User.js";
import {
  createPurchaseOrder,
  processPurchaseOrderEmail,
  processPendingPurchaseOrderEmails,
  resendPurchaseOrderEmail
} from "../src/services/purchase.service.js";
import {
  startPurchaseOrderEmailDeliveryJob,
  stopPurchaseOrderEmailDeliveryJob
} from "../src/jobs/purchaseOrderEmailDelivery.job.js";
import {
  describePurchaseOrderEmailFailure,
  getSafeSmtpConfiguration,
  isValidSupplierEmail,
  renderPurchaseOrderEmail,
  sendPurchaseOrderEmail
} from "../src/services/purchaseOrderEmail.service.js";
import { env } from "../src/config/env.js";
import { sendEmail } from "../src/services/email.service.js";

const createPurchaseOrderRecord = (email = "orders@supplier.test") => ({
  _id: new mongoose.Types.ObjectId(),
  poNumber: "PO-20261223-0001",
  supplierId: {
    name: "Supplier & Sons",
    companyName: "Supplier & Sons Ltd",
    email
  },
  items: [{
    productName: "Tea <Premium>",
    sku: "TEA-001",
    quantityOrdered: 4,
    unit: "box",
    unitCost: 125,
    taxRate: 5,
    lineTax: 25,
    lineTotal: 525
  }],
  subtotal: 500,
  taxAmount: 25,
  totalAmount: 525,
  status: "approved",
  orderDate: new Date("2026-12-23T00:00:00.000Z"),
  expectedDeliveryDate: new Date("2026-12-30T00:00:00.000Z"),
  notes: "Deliver before <noon> & call",
  emailDelivery: {
    status: "pending",
    recipient: "",
    attemptCount: 0,
    lastAttemptAt: null,
    sentAt: null,
    lastError: ""
  },
  populate: async function () {
    return this;
  }
});

const queryFor = (value) => ({
  populate() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  }
});

const withPurchaseOrderStub = async (initialRecord, callback) => {
  const originals = {
    create: PurchaseOrder.create,
    findOneAndUpdate: PurchaseOrder.findOneAndUpdate,
    findById: PurchaseOrder.findById,
    findByIdAndUpdate: PurchaseOrder.findByIdAndUpdate,
    updateOne: PurchaseOrder.updateOne,
    findOne: PurchaseOrder.findOne,
    find: PurchaseOrder.find,
    supplierFindById: Supplier.findById,
    productFind: Product.find,
    counterFindOneAndUpdate: Counter.findOneAndUpdate,
    userFind: User.find,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  let record = initialRecord;
  const updates = [];
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  const applySet = (set = {}) => {
    for (const [path, value] of Object.entries(set)) {
      const [parent, key] = path.split(".");
      record[parent][key] = value;
    }
  };
  PurchaseOrder.findOneAndUpdate = (filter, update) => {
    if (record._id.toString() !== filter._id.toString()) return queryFor(null);
    const filterClauses = filter.$or || [filter];
    const matchesStatus = filterClauses.some((clause) => {
      const status = clause["emailDelivery.status"];
      if (status?.$in) return status.$in.includes(record.emailDelivery.status);
      if (status === "sending") {
        const staleBefore = clause.$or?.[0]?.["emailDelivery.lastAttemptAt"]?.$lt;
        return (
          record.emailDelivery.status === "sending" &&
          (
            (record.emailDelivery.lastAttemptAt instanceof Date &&
              staleBefore &&
              record.emailDelivery.lastAttemptAt < staleBefore) ||
            record.emailDelivery.lastAttemptAt == null
          )
        );
      }
      return false;
    });
    if (!matchesStatus) {
      return queryFor(null);
    }
    applySet(update.$set);
    if (update.$inc?.["emailDelivery.attemptCount"]) {
      record.emailDelivery.attemptCount +=
        update.$inc["emailDelivery.attemptCount"];
    }
    return queryFor(record);
  };
  PurchaseOrder.create = async (data) => {
    Object.assign(record, data);
    record.emailDelivery = record.emailDelivery || createPurchaseOrderRecord().emailDelivery;
    return record;
  };
  PurchaseOrder.findById = () => queryFor(record);
  PurchaseOrder.find = (filter) => ({
    select() {
      return this;
    },
    limit() {
      return this;
    },
    lean: async () => {
      const staleBefore =
        filter.$or[1].$or[0]["emailDelivery.lastAttemptAt"].$lt;
      const isPending = record.emailDelivery.status === "pending";
      const isStaleSending =
        record.emailDelivery.status === "sending" &&
        (
          (record.emailDelivery.lastAttemptAt instanceof Date &&
            record.emailDelivery.lastAttemptAt < staleBefore) ||
          record.emailDelivery.lastAttemptAt == null
        );
      return isPending || isStaleSending ? [{ _id: record._id }] : [];
    }
  });
  PurchaseOrder.findByIdAndUpdate = async (_id, update) => {
    updates.push(update);
    applySet(update.$set);
    return record;
  };
  PurchaseOrder.updateOne = async (filter, update) => {
    const claimMatches =
      record._id.toString() === filter._id.toString() &&
      record.emailDelivery.status === filter["emailDelivery.status"] &&
      record.emailDelivery.lastAttemptAt?.getTime() ===
        filter["emailDelivery.lastAttemptAt"]?.getTime();
    if (!claimMatches) return { matchedCount: 0 };
    applySet(update.$set);
    return { matchedCount: 1 };
  };
  try {
    await callback({ record, updates });
  } finally {
    PurchaseOrder.findOneAndUpdate = originals.findOneAndUpdate;
    PurchaseOrder.findById = originals.findById;
    PurchaseOrder.findByIdAndUpdate = originals.findByIdAndUpdate;
    PurchaseOrder.updateOne = originals.updateOne;
    PurchaseOrder.findOne = originals.findOne;
    PurchaseOrder.find = originals.find;
    Supplier.findById = originals.supplierFindById;
    Product.find = originals.productFind;
    Counter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    User.find = originals.userFind;
    PurchaseOrder.create = originals.create;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

const withCapturedEmailLogs = async (callback) => {
  const originals = {
    info: console.info,
    warn: console.warn,
    error: console.error
  };
  const entries = [];
  for (const level of Object.keys(originals)) {
    console[level] = (message, details) => entries.push({ level, message, details });
  }
  try {
    return await callback(entries);
  } finally {
    Object.assign(console, {
      info: originals.info,
      warn: originals.warn,
      error: originals.error
    });
  }
};

test("purchase order email template contains complete GST, totals, dates and escaped notes", () => {
  const record = createPurchaseOrderRecord();
  record.discountAmount = 20;
  record.additionalCharges = 10;
  record.deliveryAddress = "Warehouse <North>";
  record.paymentTerms = "Net 30 & confirmed";
  const { subject, html, text } = renderPurchaseOrderEmail(
    record,
    {
      ...record.supplierId,
      contactPerson: "A & B",
      phone: "+91 98765 43210",
      alternatePhone: "+91 98765 00000",
      address: "12 Market Road",
      city: "Pune",
      state: "Maharashtra",
      postalCode: "411001",
      gstin: "27ABCDE1234F1Z5"
    }
  );
  assert.equal(subject, "New Purchase Order - PO-20261223-0001 - SmartMart");
  assert.match(html, /Supplier &amp; Sons Ltd/);
  assert.match(html, /Status/);
  assert.match(html, /Approved/);
  assert.match(html, /Contact: A &amp; B/);
  assert.match(html, /12 Market Road/);
  assert.match(html, /Pune, Maharashtra/);
  assert.match(html, /411001/);
  assert.match(html, /GSTIN: 27ABCDE1234F1Z5/);
  assert.match(html, /TEA-001/);
  assert.match(html, /4/);
  assert.match(html, />box</);
  assert.match(html, /5%/);
  assert.match(html, /₹525/);
  assert.match(html, /Discount/);
  assert.match(html, /Additional charges/);
  assert.match(html, /Warehouse &lt;North&gt;/);
  assert.match(html, /Net 30 &amp; confirmed/);
  assert.match(html, /Deliver before &lt;noon&gt; &amp; call/);
  assert.doesNotMatch(html, /Tea <Premium>/);
  assert.match(text, /Expected delivery:/);
  assert.match(text, /Grand total: ₹525/);
  assert.match(text, /Discount: ₹20/);
  assert.match(text, /Payment terms: Net 30 & confirmed/);
});

test("purchase order email safely omits unavailable optional information", () => {
  const record = createPurchaseOrderRecord();
  record.expectedDeliveryDate = null;
  record.notes = "";
  record.items[0].unit = "";
  const { html } = renderPurchaseOrderEmail(record, {
    name: "Basic Supplier",
    email: "basic@supplier.test"
  });
  assert.match(html, /Basic Supplier/);
  assert.match(html, />—</);
  assert.doesNotMatch(html, /Expected delivery/);
  assert.doesNotMatch(html, /Delivery address/);
  assert.doesNotMatch(html, /Payment terms/);
  assert.doesNotMatch(html, /Purchase notes/);
  assert.doesNotMatch(html, /Discount/);
  assert.doesNotMatch(html, /Additional charges/);
});

test("supplier email validation and SMTP failure messages are actionable and secret-safe", () => {
  assert.equal(isValidSupplierEmail("orders@supplier.test"), true);
  assert.equal(isValidSupplierEmail("not-an-email"), false);
  assert.equal(isValidSupplierEmail("orders @supplier.test"), false);

  const originalSettings = {
    smtpHost: env.smtpHost,
    smtpPort: env.smtpPort,
    smtpSecure: env.smtpSecure,
    smtpUser: env.smtpUser,
    smtpPassword: env.smtpPassword,
    smtpFrom: env.smtpFrom
  };
  env.smtpHost = "smtp.test";
  env.smtpPort = 465;
  env.smtpSecure = true;
  env.smtpUser = "smtp-user-secret";
  env.smtpPassword = "smtp-password-secret";
  env.smtpFrom = "no-reply@supplier.test";
  try {
    assert.deepEqual(getSafeSmtpConfiguration(), {
      hostConfigured: true,
      port: 465,
      secure: true,
      userConfigured: true,
      passwordConfigured: true,
      fromConfigured: true
    });
    const authFailure = describePurchaseOrderEmailFailure({
      code: "EAUTH",
      responseCode: 535,
      command: "AUTH",
      response: "Rejected smtp-user-secret smtp-password-secret"
    });
    assert.match(authFailure.message, /authentication was rejected/);
    assert.equal(authFailure.diagnostic.code, "EAUTH");
    assert.doesNotMatch(
      JSON.stringify(authFailure.diagnostic),
      /smtp-user-secret|smtp-password-secret/
    );
    assert.doesNotMatch(
      JSON.stringify(getSafeSmtpConfiguration()),
      /smtp-user-secret|smtp-password-secret|no-reply/
    );
    assert.match(
      describePurchaseOrderEmailFailure({ code: "ECONNREFUSED" }).message,
      /could not be reached/
    );
    assert.match(
      describePurchaseOrderEmailFailure({ code: "ETIMEDOUT" }).message,
      /connection timed out/
    );
    assert.match(
      describePurchaseOrderEmailFailure({
        code: "EENVELOPE",
        responseCode: 550
      }).message,
      /rejected the supplier recipient/
    );
  } finally {
    Object.assign(env, originalSettings);
  }
});

test("delivery logs identify claim, validation, and final status without supplier details", async () => {
  const record = createPurchaseOrderRecord();
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    await withCapturedEmailLogs(async (entries) => {
      await processPurchaseOrderEmail(savedPo._id, {
        sendEmail: async () => {}
      });

      const diagnostics = entries.map(({ details }) => details);
      assert.deepEqual(
        diagnostics.map(({ stage }) => stage),
        [
          "delivery_claim",
          "supplier_email_validation",
          "delivery_status_update"
        ]
      );
      for (const diagnostic of diagnostics) {
        assert.equal(diagnostic.purchaseOrderId, String(savedPo._id));
        assert.equal(diagnostic.attemptNumber, 1);
        assert.equal(typeof diagnostic.success, "boolean");
      }
      assert.equal(diagnostics[1].supplierEmailValid, true);
      assert.equal(diagnostics[2].finalStatus, "sent");
      assert.equal(diagnostics[2].statusPersisted, true);
      assert.equal(diagnostics[0].deliverySource, "direct");
      assert.doesNotMatch(JSON.stringify(entries), /orders@supplier\.test|Supplier & Sons/);
    });
  });
});

test("product and SMTP diagnostics include stage results and recipient counts only", async () => {
  const record = createPurchaseOrderRecord();
  const productId = new mongoose.Types.ObjectId();
  record.emailDelivery.attemptCount = 4;
  record.items[0].productId = productId;

  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    Product.find = () => ({
      select() {
        return this;
      },
      lean: async () => [{ _id: productId, unit: "box" }]
    });
    await withCapturedEmailLogs(async (entries) => {
      await sendPurchaseOrderEmail(
        savedPo,
        savedPo.supplierId,
        async () => ({
          response: "250 2.0.0 accepted",
          command: "DATA",
          accepted: ["orders@supplier.test"],
          rejected: []
        })
      );

      const diagnostics = entries.map(({ details }) => details);
      assert.deepEqual(
        diagnostics.map(({ stage, outcome }) => [stage, outcome]),
        [
          ["product_lookup", "started"],
          ["product_lookup", "succeeded"],
          ["smtp_send", "started"],
          ["smtp_send", "resolved"],
          ["smtp_recipient_acceptance", "accepted"]
        ]
      );
      assert.equal(diagnostics[0].attemptNumber, 4);
      assert.equal(diagnostics[1].productCount, 1);
      assert.equal(diagnostics[3].success, true);
      assert.equal(diagnostics[3].smtpResponseCode, 250);
      assert.equal(diagnostics[3].smtpCommand, "DATA");
      assert.equal(diagnostics[3].acceptedRecipientCount, 1);
      assert.equal(diagnostics[3].rejectedRecipientCount, 0);
      assert.equal(diagnostics[4].success, true);
      assert.equal(diagnostics[4].acceptedRecipientCount, 1);
      assert.doesNotMatch(
        JSON.stringify(entries),
        /orders@supplier\.test|New Purchase Order|Tea &lt;Premium&gt;/
      );
    });
  });
});

test("zero or unavailable recipient counts do not change resolved delivery status", async () => {
  const productId = new mongoose.Types.ObjectId();
  for (const smtpInfo of [
    { accepted: [], rejected: ["orders@supplier.test"] },
    { response: "250 2.0.0 accepted" }
  ]) {
    const record = createPurchaseOrderRecord();
    record.items[0].productId = productId;
    await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
      Product.find = () => ({
        select() {
          return this;
        },
        lean: async () => [{ _id: productId, unit: "box" }]
      });

      await withCapturedEmailLogs(async (entries) => {
        const result = await processPurchaseOrderEmail(savedPo._id, {
          sendEmail: (po, supplier) =>
            sendPurchaseOrderEmail(po, supplier, async () => smtpInfo)
        });
        const diagnostics = entries.map(({ details }) => details);
        const resolution = diagnostics.find(
          ({ stage, outcome }) =>
            stage === "smtp_send" && outcome === "resolved"
        );
        const acceptance = diagnostics.find(
          ({ stage }) => stage === "smtp_recipient_acceptance"
        );

        assert.equal(resolution.outcome, "resolved");
        assert.equal(resolution.success, true);
        assert.equal(result.emailDelivery.status, "sent");
        assert.ok(acceptance);
        assert.doesNotMatch(
          JSON.stringify(entries),
          /orders@supplier\.test|New Purchase Order|Tea &lt;Premium&gt;/
        );
        if (smtpInfo.accepted) {
          assert.equal(acceptance.outcome, "zero_accepted");
          assert.equal(acceptance.success, false);
          assert.equal(acceptance.acceptedRecipientCount, 0);
          assert.equal(acceptance.rejectedRecipientCount, 1);
          assert.equal("acceptedRecipientCount" in resolution, true);
        } else {
          assert.equal(acceptance.outcome, "unavailable");
          assert.equal(acceptance.success, null);
          assert.equal("acceptedRecipientCount" in acceptance, false);
          assert.equal("rejectedRecipientCount" in acceptance, false);
          assert.equal("acceptedRecipientCount" in resolution, false);
          assert.equal("rejectedRecipientCount" in resolution, false);
        }
      });
    });
  }
});

test("product lookup and SMTP failures emit safe stage-specific diagnostics", async () => {
  const record = createPurchaseOrderRecord();
  const productId = new mongoose.Types.ObjectId();
  record.items[0].productId = productId;

  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    Product.find = () => ({
      select() {
        return this;
      },
      lean: async () => {
        const error = new Error("lookup failed for orders@supplier.test");
        error.code = "ECONNRESET";
        throw error;
      }
    });
    await withCapturedEmailLogs(async (entries) => {
      await assert.rejects(sendPurchaseOrderEmail(savedPo, savedPo.supplierId));
      const diagnostic = entries.find(
        ({ details }) => details.stage === "product_lookup" && details.outcome === "failed"
      ).details;
      assert.equal(diagnostic.stage, "product_lookup");
      assert.equal(diagnostic.outcome, "failed");
      assert.equal(diagnostic.success, false);
      assert.equal(diagnostic.errorCode, "ECONNRESET");
      assert.equal(diagnostic.attemptNumber, 0);
      assert.doesNotMatch(JSON.stringify(entries), /orders@supplier\.test/);
    });

    Product.find = () => ({
      select() {
        return this;
      },
      lean: async () => [{ _id: productId, unit: "box" }]
    });
    const originalSmtpCredentials = {
      user: env.smtpUser,
      password: env.smtpPassword
    };
    env.smtpUser = "smtp-user-secret";
    env.smtpPassword = "smtp-password-secret";
    try {
      await withCapturedEmailLogs(async (entries) => {
        await assert.rejects(
          sendPurchaseOrderEmail(savedPo, savedPo.supplierId, async () => {
            const error = new Error(
              "auth failed for orders@supplier.test secret-auth-token smtp-password-secret"
            );
            error.code = "EAUTH";
            error.responseCode = 535;
            error.command = "AUTH";
            error.response =
              "535 rejected orders@supplier.test secret-auth-token smtp-user-secret smtp-password-secret";
            throw error;
          })
        );

        const smtpFailure = entries.find(
          ({ details }) =>
            details.stage === "smtp_send" && details.outcome === "failed"
        ).details;
        assert.equal(smtpFailure.success, false);
        assert.equal(smtpFailure.errorCode, "EAUTH");
        assert.equal(smtpFailure.smtpResponseCode, 535);
        assert.equal(smtpFailure.smtpCommand, "AUTH");
        assert.equal(smtpFailure.failureLayer, "smtp_stage");
        assert.doesNotMatch(
          JSON.stringify(entries),
          /orders@supplier\.test|secret-auth-token|smtp-user-secret|smtp-password-secret|auth failed/
        );
      });
    } finally {
      env.smtpUser = originalSmtpCredentials.user;
      env.smtpPassword = originalSmtpCredentials.password;
    }

    await withCapturedEmailLogs(async (entries) => {
      const result = await processPurchaseOrderEmail(savedPo._id, {
        sendEmail: (po, supplier) =>
          sendPurchaseOrderEmail(po, supplier, async () => {
            const error = new Error(
              "auth failed for orders@supplier.test secret-auth-token"
            );
            error.code = "EAUTH";
            error.responseCode = 535;
            error.command = "AUTH";
            error.response =
              "535 rejected orders@supplier.test secret-auth-token";
            throw error;
          })
      });
      const diagnostics = entries.map(({ details }) => details);
      const smtpFailure = diagnostics.find(
        ({ stage, outcome }) => stage === "smtp_send" && outcome === "failed"
      );
      const deliveryFailure = diagnostics.find(
        ({ stage }) => stage === "email_delivery_operation"
      );

      assert.equal(result.emailDelivery.status, "failed");
      assert.equal(smtpFailure.failureLayer, "smtp_stage");
      assert.equal(deliveryFailure.failureLayer, "delivery_aggregate");
      assert.equal(smtpFailure.attemptNumber, 1);
      assert.equal(deliveryFailure.attemptNumber, 1);
      assert.equal(smtpFailure.errorCode, deliveryFailure.errorCode);
      assert.doesNotMatch(
        JSON.stringify(entries),
        /orders@supplier\.test|secret-auth-token|auth failed/
      );
    });
  });
});

test("creating a purchase order sends its saved item details and idempotent retries do not resend", async () => {
  const record = createPurchaseOrderRecord();
  const supplier = {
    _id: new mongoose.Types.ObjectId(),
    name: "Supplier & Sons",
    companyName: "Supplier & Sons Ltd",
    email: "orders@supplier.test",
    isActive: true
  };
  const productId = new mongoose.Types.ObjectId();

  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    let createCount = 0;
    let sendCount = 0;
    Supplier.findById = () => ({ lean: async () => supplier });
    Product.find = () => ({
      lean: async () => [{ _id: productId, name: "Tea", sku: "TEA-001" }]
    });
    Counter.findOneAndUpdate = async () => ({ seq: 1 });
    User.find = () => ({
      select() {
        return this;
      },
      lean: async () => []
    });
    PurchaseOrder.create = async (data) => {
      createCount += 1;
      Object.assign(savedPo, data, { supplierId: supplier });
      savedPo.emailDelivery = createPurchaseOrderRecord().emailDelivery;
      return savedPo;
    };
    let requestLookupCount = 0;
    PurchaseOrder.findOne = async () => (
      requestLookupCount++ === 0 ? null : { _id: savedPo._id }
    );

    const request = {
      supplierId: supplier._id,
      items: [{
        productId: productId.toString(),
        quantityOrdered: 4,
        unitCost: 125,
        taxRate: 5
      }],
      requestKey: "client-retry-key-create-123456",
      userId: new mongoose.Types.ObjectId()
    };
    const first = await createPurchaseOrder(request);
    const retried = await createPurchaseOrder(request);

    assert.equal(first.emailDelivery.status, "pending");
    assert.equal(retried.poNumber, first.poNumber);
    assert.equal(createCount, 1);
    assert.equal(sendCount, 0);
    const sweep = await processPendingPurchaseOrderEmails({
      sendEmail: async (po, emailSupplier) => {
        sendCount += 1;
        assert.equal(po.items[0].productName, "Tea");
        assert.equal(po.items[0].sku, "TEA-001");
        assert.equal(po.totalAmount, 525);
        assert.equal(emailSupplier.email, "orders@supplier.test");
      }
    });
    assert.deepEqual(sweep, { candidateCount: 1, attemptedCount: 1 });
    assert.equal(first.emailDelivery.status, "sent");
    assert.equal(sendCount, 1);
  });
});

test("valid supplier address sends once and records sent status", async () => {
  await withPurchaseOrderStub(createPurchaseOrderRecord(), async ({ record }) => {
    let sendCount = 0;
    const result = await processPurchaseOrderEmail(record._id, {
      sendEmail: async (po, supplier) => {
        sendCount += 1;
        assert.equal(po.poNumber, record.poNumber);
        assert.equal(supplier.email, "orders@supplier.test");
      }
    });
    assert.equal(sendCount, 1);
    assert.equal(result.emailDelivery.status, "sent");
    assert.equal(result.emailDelivery.recipient, "orders@supplier.test");
    assert.equal(result.emailDelivery.attemptCount, 1);

    await processPurchaseOrderEmail(record._id, {
      sendEmail: async () => {
        sendCount += 1;
      }
    });
    assert.equal(sendCount, 1);
  });
});

test("missing supplier email and SMTP failures keep the order and record failure", async () => {
  await withPurchaseOrderStub(createPurchaseOrderRecord(" "), async ({ record }) => {
    let sendCount = 0;
    const result = await processPurchaseOrderEmail(record._id, {
      sendEmail: async () => {
        sendCount += 1;
      }
    });
    assert.equal(sendCount, 0);
    assert.equal(result.emailDelivery.status, "failed");
    assert.match(result.emailDelivery.lastError, /missing or invalid/);
    assert.equal(record.poNumber, "PO-20261223-0001");
  });

  await withPurchaseOrderStub(createPurchaseOrderRecord(), async ({ record }) => {
    const result = await processPurchaseOrderEmail(record._id, {
      sendEmail: async () => {
        const error = new Error("sensitive SMTP server detail");
        error.code = "EAUTH";
        throw error;
      }
    });
    assert.equal(result.emailDelivery.status, "failed");
    assert.match(result.emailDelivery.lastError, /authentication was rejected/);
    assert.doesNotMatch(result.emailDelivery.lastError, /sensitive/);
    assert.equal(record.poNumber, "PO-20261223-0001");
  });
});

test("Admin resend queues a failed email once and records the retry", async () => {
  const record = createPurchaseOrderRecord();
  record.emailDelivery.status = "failed";
  record.emailDelivery.attemptCount = 1;
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    let orderCreateCount = 0;
    PurchaseOrder.create = async () => {
      orderCreateCount += 1;
    };
    const result = await resendPurchaseOrderEmail(savedPo._id);
    assert.equal(result.emailDelivery.status, "pending");
    await processPendingPurchaseOrderEmails({ sendEmail: async () => {} });
    assert.equal(result.emailDelivery.status, "sent");
    assert.equal(result.emailDelivery.attemptCount, 2);
    let secondSendCount = 0;
    const alreadySent = await resendPurchaseOrderEmail(savedPo._id);
    await processPendingPurchaseOrderEmails({
      sendEmail: async () => {
        secondSendCount += 1;
      }
    });
    assert.equal(alreadySent.emailDelivery.status, "sent");
    assert.equal(secondSendCount, 0);
    assert.equal(orderCreateCount, 0);
  });
});

test("repeated email retries queue one delivery and concurrent sweeps claim it once", async () => {
  const record = createPurchaseOrderRecord();
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    let sendCount = 0;
    let finishSend;
    let markSendStarted;
    const sendStarted = new Promise((resolve) => {
      markSendStarted = resolve;
    });
    const sendEmail = () => {
      sendCount += 1;
      markSendStarted();
      return new Promise((resolve) => {
        finishSend = resolve;
      });
    };

    const [first, repeated] = await Promise.all([
      resendPurchaseOrderEmail(savedPo._id),
      resendPurchaseOrderEmail(savedPo._id)
    ]);
    assert.equal(first.emailDelivery.status, "pending");
    assert.equal(repeated.emailDelivery.status, "pending");

    const sweeps = [
      processPendingPurchaseOrderEmails({ sendEmail }),
      processPendingPurchaseOrderEmails({ sendEmail })
    ];
    await sendStarted;
    assert.equal(sendCount, 1);
    finishSend();
    await Promise.all(sweeps);
    assert.equal(savedPo.emailDelivery.status, "sent");
    assert.equal(savedPo.emailDelivery.attemptCount, 1);
  });
});

test("durable email sweep recovers a delivery claim left sending past its deadline", async () => {
  const record = createPurchaseOrderRecord();
  record.emailDelivery.status = "sending";
  record.emailDelivery.attemptCount = 1;
  record.emailDelivery.lastAttemptAt = new Date(Date.now() - 180_000);
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    let sendCount = 0;
    const result = await processPendingPurchaseOrderEmails({
      sendEmail: async () => {
        sendCount += 1;
      }
    });

    assert.equal(result.candidateCount, 1);
    assert.equal(result.attemptedCount, 1);
    assert.equal(sendCount, 1);
    assert.equal(savedPo.emailDelivery.status, "sent");
    assert.equal(savedPo.emailDelivery.attemptCount, 2);
  });
});

test("durable email sweep recovers sending orders without a claim timestamp", async () => {
  const record = createPurchaseOrderRecord();
  record.emailDelivery.status = "sending";
  record.emailDelivery.attemptCount = 1;
  record.emailDelivery.lastAttemptAt = null;
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    const result = await processPendingPurchaseOrderEmails({
      sendEmail: async () => {}
    });

    assert.equal(result.candidateCount, 1);
    assert.equal(result.attemptedCount, 1);
    assert.equal(savedPo.emailDelivery.status, "sent");
    assert.equal(savedPo.emailDelivery.attemptCount, 2);
  });
});

test("worker starts an immediate sweep, polls, and stops its timer", async () => {
  const record = createPurchaseOrderRecord();
  record.emailDelivery.status = "sent";
  await withPurchaseOrderStub(record, async () => {
    const originalSetInterval = globalThis.setInterval;
    const originalClearInterval = globalThis.clearInterval;
    const originalFind = PurchaseOrder.find;
    let intervalHandler;
    let findCount = 0;
    let clearCount = 0;
    const timer = { unref() {} };
    PurchaseOrder.find = (...args) => {
      findCount += 1;
      return originalFind(...args);
    };
    globalThis.setInterval = (handler, intervalMs) => {
      assert.equal(intervalMs, 5000);
      intervalHandler = handler;
      return timer;
    };
    globalThis.clearInterval = (value) => {
      assert.equal(value, timer);
      clearCount += 1;
    };

    try {
      startPurchaseOrderEmailDeliveryJob();
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.equal(findCount, 1);
      await intervalHandler();
      assert.equal(findCount, 2);
      await stopPurchaseOrderEmailDeliveryJob();
      assert.equal(clearCount, 1);
    } finally {
      await stopPurchaseOrderEmailDeliveryJob();
      globalThis.setInterval = originalSetInterval;
      globalThis.clearInterval = originalClearInterval;
      PurchaseOrder.find = originalFind;
    }
  });
});

test("a MongoDB sent-status failure is logged and a stale claim can recover", async () => {
  const record = createPurchaseOrderRecord();
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    const updateOne = PurchaseOrder.updateOne;
    const originalConsoleError = console.error;
    const loggedMessages = [];
    let failSentUpdate = true;
    let sendCount = 0;
    PurchaseOrder.updateOne = async (filter, update) => {
      if (
        failSentUpdate &&
        update.$set["emailDelivery.status"] === "sent"
      ) {
        failSentUpdate = false;
        throw Object.assign(new Error("database write failed"), {
          name: "MongoNetworkError",
          code: "MONGONETWORK"
        });
      }
      return updateOne(filter, update);
    };
    console.error = (...args) => loggedMessages.push(args);

    try {
      const firstSweep = await processPendingPurchaseOrderEmails({
        sendEmail: async () => {
          sendCount += 1;
        }
      });
      assert.equal(firstSweep.attemptedCount, 0);
      assert.equal(savedPo.emailDelivery.status, "sending");
      const statusFailure = loggedMessages
        .map(([, details]) => details)
        .find(
          (details) =>
            details.stage === "delivery_status_update" &&
            details.finalStatus === "sent"
        );
      assert.equal(statusFailure.attemptNumber, 1);
      assert.equal(statusFailure.success, false);
      assert.equal(statusFailure.statusPersisted, false);
      const workerFailure = loggedMessages
        .map(([, details]) => details)
        .find((details) => details.stage === "durable_delivery_attempt");
      assert.equal(workerFailure.attemptNumber, 1);
      assert.equal(workerFailure.failureLayer, "worker_aggregate");

      savedPo.emailDelivery.lastAttemptAt = new Date(Date.now() - 180_000);
      const recoverySweep = await processPendingPurchaseOrderEmails({
        sendEmail: async () => {
          sendCount += 1;
        }
      });
      assert.equal(recoverySweep.attemptedCount, 1);
      assert.equal(savedPo.emailDelivery.status, "sent");
      assert.equal(sendCount, 2);
    } finally {
      console.error = originalConsoleError;
      PurchaseOrder.updateOne = updateOne;
    }
  });
});

test("Admin can queue a stale existing order for email recovery without recreating it", async () => {
  const record = createPurchaseOrderRecord();
  record.emailDelivery.status = "sending";
  record.emailDelivery.attemptCount = 1;
  record.emailDelivery.lastAttemptAt = new Date(Date.now() - 180_000);
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    let orderCreateCount = 0;
    PurchaseOrder.create = async () => {
      orderCreateCount += 1;
    };
    const result = await resendPurchaseOrderEmail(savedPo._id);
    assert.equal(result.emailDelivery.status, "pending");
    assert.equal(result.emailDelivery.attemptCount, 1);
    assert.equal(savedPo.poNumber, "PO-20261223-0001");
    assert.equal(orderCreateCount, 0);
  });
});

test("email service rejects missing or placeholder SMTP configuration", async () => {
  const originalSettings = {
    smtpHost: env.smtpHost,
    smtpUser: env.smtpUser,
    smtpPassword: env.smtpPassword,
    smtpFrom: env.smtpFrom
  };
  env.smtpHost = "your_smtp_host";
  env.smtpUser = "";
  env.smtpPassword = "";
  env.smtpFrom = "";
  try {
    await assert.rejects(
      sendEmail({
        to: "orders@supplier.test",
        subject: "Purchase order",
        html: "<p>PO</p>",
        text: "PO"
      }),
      /SMTP settings are incomplete/
    );
  } finally {
    Object.assign(env, originalSettings);
  }
});

test("concurrent delivery claims prevent duplicate sends", async () => {
  await withPurchaseOrderStub(createPurchaseOrderRecord(), async ({ record }) => {
    let sendCount = 0;
    let finishSend;
    const sendEmail = () => {
      sendCount += 1;
      return new Promise((resolve) => {
        finishSend = resolve;
      });
    };
    const first = processPurchaseOrderEmail(record._id, { sendEmail });
    const second = processPurchaseOrderEmail(record._id, { sendEmail });
    const secondResult = await second;
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(sendCount, 1);
    assert.equal(secondResult.emailDelivery.status, "sending");
    finishSend();
    await Promise.all([first, second]);
    assert.equal(record.emailDelivery.status, "sent");
  });
});

test("repeating a create request key returns the existing purchase order", async () => {
  const record = createPurchaseOrderRecord();
  record.emailDelivery.status = "sent";
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    let supplierLookupCount = 0;
    Supplier.findById = () => {
      supplierLookupCount += 1;
      throw new Error("An idempotent retry must not start a new order.");
    };
    PurchaseOrder.findOne = async () => ({ _id: savedPo._id });

    const result = await createPurchaseOrder({
      supplierId: new mongoose.Types.ObjectId(),
      items: [],
      requestKey: "client-retry-key-123456",
      userId: new mongoose.Types.ObjectId()
    });
    assert.equal(result.poNumber, savedPo.poNumber);
    assert.equal(supplierLookupCount, 0);
  });
});

test("idempotent retry completes a pending delivery without creating another order", async () => {
  const record = createPurchaseOrderRecord();
  await withPurchaseOrderStub(record, async ({ record: savedPo }) => {
    let sendCount = 0;
    Supplier.findById = () => {
      throw new Error("An idempotent retry must not recreate its supplier lookup.");
    };
    PurchaseOrder.findOne = async () => ({ _id: savedPo._id, emailDelivery: savedPo.emailDelivery });

    const result = await createPurchaseOrder({
      supplierId: new mongoose.Types.ObjectId(),
      items: [],
      requestKey: "client-retry-key-pending-123456",
      userId: new mongoose.Types.ObjectId()
    });
    assert.equal(result.emailDelivery.status, "pending");
    await processPendingPurchaseOrderEmails({
      sendEmail: async () => {
        sendCount += 1;
      }
    });
    assert.equal(sendCount, 1);
    assert.equal(result.emailDelivery.status, "sent");
  });
});
