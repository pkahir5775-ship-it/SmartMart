import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PRODUCT_UNITS, Product } from "../src/models/Product.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import {
  buildSeedImageBackfillOperations,
  validateSeedProductIdentityMatches
} from "../scripts/seed-supermarket-products.js";
import { renderSeedProductImage } from "../scripts/generate-supermarket-product-images.js";
import {
  buildSeedBatches,
  getSeedStockTotal,
  seedCategories,
  seedProducts,
  validateSeedData
} from "../scripts/supermarket-seed-data.js";

const backendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("seed catalog has 200+ unique, schema-compatible products with valid EAN-13 barcodes", () => {
  const summary = validateSeedData();
  const categoryCounts = new Map();

  assert.ok(summary.productCount >= 200);
  assert.equal(summary.categoryCount, 11);
  assert.equal(new Set(seedProducts.map(({ sku }) => sku)).size, seedProducts.length);
  assert.equal(new Set(seedProducts.map(({ imageUrl }) => imageUrl)).size, seedProducts.length);
  assert.equal(
    new Set(seedProducts.map(({ barcode }) => barcode)).size,
    seedProducts.length
  );

  for (const product of seedProducts) {
    assert.ok(product.name.length >= 2 && product.name.length <= 120);
    assert.equal(product.imageUrl, `/product-images/${product.sku}.svg`);
    assert.notEqual(product.imageType, "generic-product");
    assert.ok(PRODUCT_UNITS.includes(product.unit));
    assert.ok(product.costPrice > 0 && product.costPrice < product.sellingPrice);
    assert.ok([0, 5, 12, 18, 28].includes(product.gstRate));
    categoryCounts.set(
      product.categorySlug,
      (categoryCounts.get(product.categorySlug) || 0) + 1
    );

    const digits = product.barcode.slice(0, 12);
    const sum = [...digits].reduce(
      (total, digit, index) =>
        total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0
    );
    assert.equal(Number(product.barcode[12]), (10 - (sum % 10)) % 10);
  }

  assert.deepEqual(
    [...categoryCounts.values()],
    seedCategories.map(() => 20)
  );
});

test("all 220 seed products have optimized local SVG illustrations", async () => {
  const imageDirectory = resolve(backendDirectory, "../frontend/public/product-images");

  for (const product of seedProducts) {
    const imagePath = resolve(imageDirectory, `${product.sku}.svg`);
    await access(imagePath);
    const [image, imageStats] = await Promise.all([
      readFile(imagePath, "utf8"),
      stat(imagePath)
    ]);

    assert.match(image, /<svg\b/);
    assert.match(image, /<title id="title">/);
    assert.ok(imageStats.size < 12 * 1024, `${product.sku} illustration is unexpectedly large.`);
    assert.doesNotMatch(image, /(?:href|src)="https?:\/\//);
  }
});

test("seed image backfill only fills blank images on seed-owned products", () => {
  const operations = buildSeedImageBackfillOperations();
  assert.equal(operations.length, seedProducts.length);

  for (const [index, { updateOne }] of operations.entries()) {
    assert.equal(updateOne.filter.seedKey, seedProducts[index].seedKey);
    assert.deepEqual(updateOne.filter.imageUrl, { $in: ["", null] });
    assert.deepEqual(updateOne.filter.cloudinaryPublicId, { $in: ["", null] });
    assert.deepEqual(updateOne.update, {
      $set: { imageUrl: seedProducts[index].imageUrl }
    });
    assert.equal(updateOne.upsert, false);
  }
});

test("missing catalog entries render a generic fallback illustration", () => {
  const fallback = renderSeedProductImage({
    name: "Product image unavailable",
    brand: "SmartMart",
    imageType: "generic-product"
  });
  assert.match(fallback, /Product image unavailable/);
  assert.match(fallback, /SUPERMARKET ITEM/);
});

test("seeded batches have positive stock, matching product totals and non-expired FEFO dates", () => {
  const now = new Date("2025-01-01T00:00:00.000Z");
  const product = seedProducts.find(({ perishable }) => perishable);
  const sequence = seedProducts.indexOf(product) + 1;
  const batches = buildSeedBatches(
    { ...product, _id: "seed-product-id" },
    sequence,
    now
  );

  assert.equal(batches.length, 2);
  assert.ok(batches.every(({ quantity, purchasePrice }) => quantity > 0 && purchasePrice === product.costPrice));
  assert.equal(
    batches.reduce((total, batch) => total + batch.quantity, 0),
    getSeedStockTotal(sequence)
  );
  assert.ok(batches.every(({ expiryDate }) => expiryDate > now));
  assert.ok(batches[0].expiryDate < batches[1].expiryDate);

  const nonPerishable = seedProducts.find(({ perishable: value }) => !value);
  const nonPerishableSequence = seedProducts.indexOf(nonPerishable) + 1;
  assert.ok(
    buildSeedBatches(
      { ...nonPerishable, _id: "another-seed-product" },
      nonPerishableSequence,
      now
    ).every(({ expiryDate }) => expiryDate === null)
  );
});

test("all seed products and generated inventory batches pass their Mongoose schemas", async () => {
  const categoryId = "507f1f77bcf86cd799439011";
  const now = new Date("2025-01-01T00:00:00.000Z");

  for (const [index, product] of seedProducts.entries()) {
    const sequence = index + 1;
    const productId = "507f1f77bcf86cd799439012";
    const productDocument = new Product({
      ...product,
      categoryId,
      totalStock: getSeedStockTotal(sequence),
      isActive: true,
      seedState: "complete"
    });
    await productDocument.validate();

    for (const batch of buildSeedBatches(
      { ...product, _id: productId },
      sequence,
      now
    )) {
      const batchDocument = new InventoryBatch(batch);
      await batchDocument.validate();
    }
  }
});

test("seed ownership fields are not exposed by Product serialization", () => {
  const product = new Product({
    name: "Seed Marker Check",
    sku: "SEED-MARKER",
    categoryId: "507f1f77bcf86cd799439011",
    costPrice: 1,
    sellingPrice: 2,
    seedKey: "smartmart-supermarket-v1:SEED-MARKER",
    seedState: "pending"
  });

  assert.equal(product.toJSON().seedKey, undefined);
  assert.equal(product.toJSON().seedState, undefined);
  assert.equal(product.toObject().seedKey, undefined);
  assert.equal(product.toObject().seedState, undefined);
});

test("seed identity preflight rejects user records and crossed SKU/barcode ownership", () => {
  const [first, second] = seedProducts;
  assert.doesNotThrow(() =>
    validateSeedProductIdentityMatches([
      { sku: first.sku, barcode: first.barcode, seedKey: first.seedKey }
    ])
  );
  assert.throws(
    () =>
      validateSeedProductIdentityMatches([
        { sku: first.sku, barcode: second.barcode, seedKey: first.seedKey }
      ]),
    /Refusing to overwrite existing product/
  );
  assert.throws(
    () =>
      validateSeedProductIdentityMatches([
        { sku: first.sku, barcode: first.barcode }
      ]),
    /Refusing to overwrite existing product/
  );
  assert.throws(
    () =>
      validateSeedProductIdentityMatches([
        { sku: "UNRELATED-SKU", barcode: "UNRELATED-BARCODE", seedKey: first.seedKey }
      ]),
    /Refusing to overwrite existing product/
  );
});

test("seed script refuses to run without explicit confirmation before connecting to MongoDB", () => {
  const result = spawnSync(
    process.execPath,
    [resolve(backendDirectory, "scripts", "seed-supermarket-products.js")],
    { cwd: process.cwd(), encoding: "utf8" }
  );
  const output = `${result.stdout}${result.stderr}`;

  assert.equal(result.status, 1);
  assert.match(output, /No database changes were made/);
  assert.doesNotMatch(output, /\[MongoDB\]/);
});
