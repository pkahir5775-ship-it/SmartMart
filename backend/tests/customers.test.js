import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Customer } from "../src/models/Customer.js";
import { Sale } from "../src/models/Sale.js";
import { ROLES } from "../src/constants/roles.js";
import { requireAdmin, requirePosAccess } from "../src/middleware/role.middleware.js";
import {
  createCustomer,
  getCustomerPurchaseHistory,
  searchActiveCustomers,
  setCustomerStatus,
  updateCustomer
} from "../src/services/customer.service.js";
import {
  createCustomerSchema,
  customerSearchQuerySchema,
  updateCustomerSchema
} from "../src/validators/customer.validator.js";

const userId = new mongoose.Types.ObjectId();

const copy = (value) => ({ ...value });

const matchesCustomer = (customer, filter) => {
  if (filter.mobile && customer.mobile !== filter.mobile) return false;
  if (filter._id && filter._id.$ne && customer._id.toString() === filter._id.$ne.toString()) {
    return false;
  }
  if (filter.isActive !== undefined && customer.isActive !== filter.isActive) {
    return false;
  }
  if (
    filter.$or &&
    !filter.$or.some((condition) =>
      Object.entries(condition).some(([field, expression]) =>
        expression instanceof RegExp
          ? expression.test(customer[field])
          : customer[field] === expression
      )
    )
  ) {
    return false;
  }
  return true;
};

const withCustomerServiceStubs = async (
  { customers: initialCustomers = [], sales: initialSales = [] } = {},
  callback
) => {
  const originals = {
    customerFindOne: Customer.findOne,
    customerFind: Customer.find,
    customerFindById: Customer.findById,
    customerFindByIdAndUpdate: Customer.findByIdAndUpdate,
    customerCreate: Customer.create,
    customerCountDocuments: Customer.countDocuments,
    saleFind: Sale.find,
    saleCountDocuments: Sale.countDocuments,
    saleAggregate: Sale.aggregate,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  const customers = initialCustomers.map(copy);
  const sales = initialSales.map(copy);
  const asQuery = (records) => {
    let start = 0;
    let end = Infinity;
    const query = {
      select() {
        return this;
      },
      sort() {
        return this;
      },
      skip(value) {
        start = value;
        return this;
      },
      limit(value) {
        end = start + value;
        return this;
      },
      lean: async () => records.slice(start, end).map(copy)
    };
    return query;
  };

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Customer.findOne = (filter) => ({
    lean: async () => {
      const customer = customers.find((entry) => matchesCustomer(entry, filter));
      return customer ? copy(customer) : null;
    }
  });
  Customer.find = (filter) =>
    asQuery(customers.filter((customer) => matchesCustomer(customer, filter)));
  Customer.findById = (id) => {
    const customer = customers.find((entry) => entry._id.toString() === id.toString());
    if (!customer) return { lean: async () => null };
    const document = {
      ...customer,
      lean: async () => copy(customer),
      save: async () => {
        Object.assign(customer, document);
        delete customer.lean;
        delete customer.save;
        return document;
      }
    };
    return document;
  };
  Customer.findByIdAndUpdate = async (id, update) => {
    const customer = customers.find((entry) => entry._id.toString() === id.toString());
    if (!customer) return null;
    Object.assign(customer, update);
    return copy(customer);
  };
  Customer.create = async (payload) => {
    if (customers.some((customer) => customer.mobile === payload.mobile)) {
      const error = new Error("Duplicate mobile number");
      error.code = 11000;
      throw error;
    }
    const customer = { ...payload, _id: new mongoose.Types.ObjectId() };
    customers.push(customer);
    return copy(customer);
  };
  Customer.countDocuments = async (filter) =>
    customers.filter((customer) => matchesCustomer(customer, filter)).length;
  Sale.find = (filter) =>
    asQuery(
      sales.filter((sale) => {
        if (sale.status !== filter.status) return false;
        return filter.$or.some((condition) =>
          Object.entries(condition).some(([field, value]) =>
            value instanceof mongoose.Types.ObjectId
              ? sale[field]?.toString() === value.toString()
              : sale[field] === value
          )
        );
      })
    );
  Sale.countDocuments = async (filter) =>
    sales.filter((sale) => {
      if (sale.status !== filter.status) return false;
      return filter.$or.some((condition) =>
        Object.entries(condition).some(([field, value]) =>
          value instanceof mongoose.Types.ObjectId
            ? sale[field]?.toString() === value.toString()
            : sale[field] === value
        )
      );
    }).length;
  Sale.aggregate = async () => {
    const total = sales
      .filter((sale) => sale.status === "completed")
      .reduce(
        (sum, sale) =>
          sum +
          (sale.customerId?.toString() === initialCustomers[0]?._id.toString() ||
          sale.customerMobile === initialCustomers[0]?.mobile
            ? sale.totalAmount
            : 0),
        0
      );
    return total ? [{ totalAmount: total }] : [];
  };

  try {
    await callback({ customers, sales });
  } finally {
    Customer.findOne = originals.customerFindOne;
    Customer.find = originals.customerFind;
    Customer.findById = originals.customerFindById;
    Customer.findByIdAndUpdate = originals.customerFindByIdAndUpdate;
    Customer.create = originals.customerCreate;
    Customer.countDocuments = originals.customerCountDocuments;
    Sale.find = originals.saleFind;
    Sale.countDocuments = originals.saleCountDocuments;
    Sale.aggregate = originals.saleAggregate;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("customer validators require a unique-format mobile and allow optional details", () => {
  const valid = createCustomerSchema.safeParse({
    name: "  Asha Sharma  ",
    mobile: "9876543210",
    email: "ASHA@example.com"
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.name, "Asha Sharma");
  assert.equal(valid.data.email, "asha@example.com");
  assert.equal(valid.data.address, "");
  assert.equal(
    createCustomerSchema.safeParse({ name: "A", mobile: "98765" }).success,
    false
  );
  assert.equal(
    createCustomerSchema.safeParse({
      name: "Asha Sharma",
      mobile: "9876543210",
      email: "not-an-email"
    }).success,
    false
  );
  assert.equal(updateCustomerSchema.safeParse({}).success, false);
  assert.equal(
    customerSearchQuerySchema.safeParse({ search: "  9876  " }).data.search,
    "9876"
  );
});

test("customer schema enforces a unique mobile index", () => {
  assert.ok(
    Customer.schema
      .indexes()
      .some(([fields, options]) => fields.mobile === 1 && options.unique)
  );
});

test("customer create and update reject duplicate mobile numbers", async () => {
  const existing = {
    _id: new mongoose.Types.ObjectId(),
    name: "Existing Customer",
    mobile: "9876543210",
    email: "",
    address: "",
    isActive: true
  };
  const other = {
    _id: new mongoose.Types.ObjectId(),
    name: "Another Customer",
    mobile: "9123456780",
    email: "",
    address: "",
    isActive: true
  };
  await withCustomerServiceStubs({ customers: [existing, other] }, async ({ customers }) => {
    await assert.rejects(
      createCustomer({
        name: "Duplicate Customer",
        mobile: existing.mobile,
        email: "",
        address: ""
      }, userId),
      (error) => error.statusCode === 409
    );
    await assert.rejects(
      updateCustomer(other._id.toString(), { mobile: existing.mobile }),
      (error) => error.statusCode === 409
    );
    assert.equal(customers.length, 2);
    assert.equal(customers[1].mobile, other.mobile);
  });
});

test("POS customer search returns only active name or mobile matches", async () => {
  const customers = [
    { _id: new mongoose.Types.ObjectId(), name: "Asha Sharma", mobile: "9876543210", isActive: true },
    { _id: new mongoose.Types.ObjectId(), name: "Archived Asha", mobile: "9876500000", isActive: false },
    { _id: new mongoose.Types.ObjectId(), name: "Other", mobile: "9123456780", isActive: true }
  ];
  await withCustomerServiceStubs({ customers }, async () => {
    const byName = await searchActiveCustomers({ search: "asha", limit: 8 });
    const byMobile = await searchActiveCustomers({ search: "9876", limit: 8 });
    assert.deepEqual(byName.map((customer) => customer.name), ["Asha Sharma"]);
    assert.deepEqual(byMobile.map((customer) => customer.mobile), ["9876543210"]);
  });
});

test("customer purchase history includes linked and legacy mobile sales with snapshots", async () => {
  const customer = {
    _id: new mongoose.Types.ObjectId(),
    name: "Asha Sharma",
    mobile: "9876543210",
    isActive: true
  };
  const sales = [
    {
      _id: new mongoose.Types.ObjectId(),
      customerId: customer._id,
      customerMobile: customer.mobile,
      status: "completed",
      saleNumber: "SALE-001",
      saleDate: new Date("2026-01-02T00:00:00.000Z"),
      items: [{ productName: "Rice", sku: "RICE-01", quantity: 2, lineTotal: 100 }],
      totalAmount: 100
    },
    {
      _id: new mongoose.Types.ObjectId(),
      customerId: null,
      customerMobile: customer.mobile,
      status: "completed",
      saleNumber: "SALE-002",
      saleDate: new Date("2026-01-01T00:00:00.000Z"),
      items: [{ productName: "Milk", sku: "MILK-01", quantity: 1, lineTotal: 50 }],
      totalAmount: 50
    },
    {
      _id: new mongoose.Types.ObjectId(),
      customerId: null,
      customerMobile: "9000000000",
      status: "completed",
      saleNumber: "SALE-003",
      saleDate: new Date("2026-01-03T00:00:00.000Z"),
      items: [],
      totalAmount: 900
    }
  ];
  await withCustomerServiceStubs({ customers: [customer], sales }, async () => {
    const result = await getCustomerPurchaseHistory(customer._id.toString(), {
      page: 1,
      limit: 1
    });
    assert.equal(result.customer.name, customer.name);
    assert.equal(result.summary.totalPurchases, 2);
    assert.equal(result.summary.totalAmount, 150);
    assert.equal(result.sales.length, 1);
    assert.equal(result.pagination.totalPages, 2);
  });
});

test("archiving removes customer from active POS search while allowing restore", async () => {
  const customer = {
    _id: new mongoose.Types.ObjectId(),
    name: "Asha Sharma",
    mobile: "9876543210",
    isActive: true
  };
  await withCustomerServiceStubs({ customers: [customer] }, async () => {
    await setCustomerStatus(customer._id.toString(), false);
    assert.deepEqual(
      await searchActiveCustomers({ search: "Asha" }),
      []
    );
    const restored = await setCustomerStatus(customer._id.toString(), true);
    assert.equal(restored.isActive, true);
    assert.equal(
      (await searchActiveCustomers({ search: "Asha" })).length,
      1
    );
  });
});

test("customer administration stays Admin-only while POS roles can use POS access", () => {
  const roleError = (middleware, role) => {
    let error;
    middleware({ user: { role } }, {}, (nextError) => {
      error = nextError;
    });
    return error;
  };
  assert.equal(roleError(requireAdmin, ROLES.ADMIN), undefined);
  assert.equal(roleError(requireAdmin, ROLES.CASHIER).statusCode, 403);
  assert.equal(roleError(requirePosAccess, ROLES.CASHIER), undefined);
});
