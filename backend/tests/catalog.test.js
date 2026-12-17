import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/constants/roles.js";
import { User } from "../src/models/User.js";
import { Category } from "../src/models/Category.js";
import { Product } from "../src/models/Product.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { getProducts } from "../src/services/product.service.js";
import {
  createCategorySchema,
  categoryQuerySchema
} from "../src/validators/category.validator.js";
import {
  createProductSchema,
  productQuerySchema,
  updateProductSchema
} from "../src/validators/product.validator.js";
import app from "../src/app.js";

test("Category model validates name and auto-generates slug", async () => {
  const invalid = new Category({});
  await assert.rejects(invalid.validate(), (err) => Boolean(err.errors.name));

  const valid = new Category({ name: "Dairy & Eggs" });
  await valid.validate();
  assert.equal(valid.slug, "dairy-eggs");
  assert.equal(valid.isActive, true);
});

test("Product model validates fields, allows omitted barcode, and rejects negative price or invalid GST", async () => {
  const validNoBarcode = new Product({
    name: "Loose Basmati Rice",
    sku: "GRN-001",
    categoryId: new mongoose.Types.ObjectId(),
    costPrice: 80,
    sellingPrice: 105,
    gstRate: 5,
    unit: "kg",
    minStockLevel: 20
  });
  await validNoBarcode.validate();
  assert.equal(validNoBarcode.barcode, undefined);

  const invalid = new Product({
    name: "Bad Item",
    sku: "BAD-1",
    categoryId: new mongoose.Types.ObjectId(),
    costPrice: -5,
    sellingPrice: 10,
    gstRate: 99,
    unit: "pcs"
  });
  await assert.rejects(invalid.validate(), (err) => {
    assert.ok(err.errors.costPrice);
    assert.ok(err.errors.gstRate);
    return true;
  });

  const imageProduct = new Product({
    name: "Image Product",
    sku: "IMG-001",
    categoryId: new mongoose.Types.ObjectId(),
    costPrice: 1,
    sellingPrice: 2,
    imageUrl: "https://res.cloudinary.com/demo/image/upload/SmartMart/products/image-1.png",
    cloudinaryPublicId: "SmartMart/products/image-1"
  });
  await imageProduct.validate();
  assert.equal(imageProduct.cloudinaryPublicId, "SmartMart/products/image-1");
});

test("Category & Product validators normalize inputs and enforce schemas", () => {
  const catValid = createCategorySchema.safeParse({ name: "  Beverages  " });
  assert.equal(catValid.success, true);
  assert.equal(catValid.data.name, "Beverages");

  const catQuery = categoryQuerySchema.safeParse({ page: "2", limit: "10" });
  assert.equal(catQuery.success, true);
  assert.equal(catQuery.data.page, 2);

  const prodValid = createProductSchema.safeParse({
    name: "Amul Milk 1L",
    sku: "dry-101",
    barcode: "",
    categoryId: "507f1f77bcf86cd799439011",
    costPrice: "58",
    sellingPrice: "66",
    gstRate: "0",
    unit: "l",
    minStockLevel: "15"
  });
  assert.equal(prodValid.success, true);
  assert.equal(prodValid.data.sku, "DRY-101");
  assert.equal(prodValid.data.barcode, "");

  const localSeedImage = createProductSchema.safeParse({
    name: "Seed Image Product",
    sku: "IMG-LOCAL-001",
    categoryId: "507f1f77bcf86cd799439011",
    costPrice: "1",
    sellingPrice: "2",
    imageUrl: "/product-images/SM-DAI-001.svg"
  });
  assert.equal(localSeedImage.success, true);
  assert.equal(
    updateProductSchema.safeParse({
      imageUrl: "/product-images/SM-DAI-001.svg"
    }).success,
    true
  );

  for (const imageUrl of [
    "/product-images/../secret.svg",
    "/product-images/photo.png",
    "javascript:alert(1)"
  ]) {
    assert.equal(
      createProductSchema.safeParse({
        name: "Invalid Image Product",
        sku: "IMG-LOCAL-002",
        categoryId: "507f1f77bcf86cd799439011",
        costPrice: "1",
        sellingPrice: "2",
        imageUrl
      }).success,
      false
    );
  }

  const imageUpdate = updateProductSchema.safeParse({
    imageUrl: "",
    cloudinaryPublicId: ""
  });
  assert.equal(imageUpdate.success, true);

  const invalidImageId = createProductSchema.safeParse({
    name: "Image Product",
    sku: "IMG-001",
    categoryId: "507f1f77bcf86cd799439011",
    costPrice: "1",
    sellingPrice: "2",
    imageUrl: "https://res.cloudinary.com/demo/image/upload/image.png",
    cloudinaryPublicId: "other-folder/image-1"
  });
  assert.equal(invalidImageId.success, false);

  const prodQuery = productQuerySchema.safeParse({
    sortBy: "sellingPrice",
    sortOrder: "asc"
  });
  assert.equal(prodQuery.success, true);
});

test("POS product search includes sellable batch stock only when requested", async () => {
  const originalFind = Product.find;
  const originalCountDocuments = Product.countDocuments;
  const originalAggregate = InventoryBatch.aggregate;
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const product = {
    _id: new mongoose.Types.ObjectId(),
    totalStock: 8,
    name: "Test Product"
  };
  let aggregationCalls = 0;

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Product.find = () => ({
    populate() {
      return this;
    },
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    lean: async () => [product]
  });
  Product.countDocuments = async () => 1;
  InventoryBatch.aggregate = async () => {
    aggregationCalls += 1;
    return [{ _id: product._id, quantity: 3 }];
  };

  try {
    const catalogResult = await getProducts({});
    assert.equal("availableStock" in catalogResult.products[0], false);
    assert.equal(aggregationCalls, 0);

    const posResult = await getProducts({ includeAvailableStock: "true" });
    assert.equal(posResult.products[0].totalStock, 8);
    assert.equal(posResult.products[0].availableStock, 3);
    assert.equal(aggregationCalls, 1);
  } finally {
    Product.find = originalFind;
    Product.countDocuments = originalCountDocuments;
    InventoryBatch.aggregate = originalAggregate;
    if (readyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("Catalog & Barcode HTTP endpoints enforce JWT auth, RBAC, and validation", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_catalog_tests";

  const cashierToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439012", role: ROLES.CASHIER },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const managerToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439013", role: ROLES.STORE_MANAGER },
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
    if (id === "507f1f77bcf86cd799439012") {
      return { _id: id, role: ROLES.CASHIER, isActive: true };
    }
    if (id === "507f1f77bcf86cd799439013") {
      return { _id: id, role: ROLES.STORE_MANAGER, isActive: true };
    }
    return null;
  };

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    // 1. Unauthenticated requests blocked (401)
    const unauthCats = await fetch(`${baseUrl}/categories`);
    assert.equal(unauthCats.status, 401);

    const unauthProds = await fetch(`${baseUrl}/products`);
    assert.equal(unauthProds.status, 401);

    const unauthBarcode = await fetch(`${baseUrl}/barcodes/lookup/8901234567890`);
    assert.equal(unauthBarcode.status, 401);

    const unauthProductImage = await fetch(`${baseUrl}/products/images/upload`, {
      method: "POST"
    });
    assert.equal(unauthProductImage.status, 401);

    // 2. Cashier cannot create category or product (403)
    const cashierCreateCat = await fetch(`${baseUrl}/categories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cashierToken}`
      },
      body: JSON.stringify({ name: "Snacks" })
    });
    assert.equal(cashierCreateCat.status, 403);

    const cashierCreateProd = await fetch(`${baseUrl}/products`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cashierToken}`
      },
      body: JSON.stringify({
        name: "Chips",
        sku: "SNK-1",
        categoryId: "507f1f77bcf86cd799439011",
        costPrice: 10,
        sellingPrice: 20
      })
    });
    assert.equal(cashierCreateProd.status, 403);

    const cashierProductImage = await fetch(`${baseUrl}/products/images/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cashierToken}` }
    });
    assert.equal(cashierProductImage.status, 403);

    // 3. StoreManager validation errors return 400
    const badProductPayload = await fetch(`${baseUrl}/products`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${managerToken}`
      },
      body: JSON.stringify({ name: "X", sku: "!!", costPrice: -10 })
    });
    assert.equal(badProductPayload.status, 400);

    const managerMissingProductImage = await fetch(`${baseUrl}/products/images/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${managerToken}` }
    });
    assert.equal(managerMissingProductImage.status, 400);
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
