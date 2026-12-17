import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { Category } from "../src/models/Category.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { Product } from "../src/models/Product.js";
import { Sale } from "../src/models/Sale.js";
import { StockMovement } from "../src/models/StockMovement.js";
import {
  buildSeedBatches,
  getSeedStockTotal,
  seedCategories,
  seedProducts,
  validateSeedData
} from "./supermarket-seed-data.js";

const ensureCategories = async () => {
  const categoriesBySlug = new Map();
  let createdCount = 0;

  for (const category of seedCategories) {
    let document = await Category.findOne({
      $or: [{ slug: category.slug }, { name: category.name }]
    })
      .collation({ locale: "en", strength: 2 })
      .lean();

    if (!document) {
      document = await Category.create({
        name: category.name,
        description: `${category.name} category used by the SmartMart sample catalog.`
      });
      createdCount += 1;
    }

    if (document.name.toLowerCase() !== category.name.toLowerCase()) {
      throw new Error(
        `Category slug '${category.slug}' belongs to '${document.name}'. Refusing to assign seed products to the wrong category.`
      );
    }
    if (!document.isActive) {
      throw new Error(
        `Category '${category.name}' already exists but is inactive. Activate it before seeding.`
      );
    }
    categoriesBySlug.set(category.slug, document._id);
  }

  return { categoriesBySlug, createdCount };
};

export const validateSeedProductIdentityMatches = (
  existingProducts,
  products = seedProducts
) => {
  const expectedBySku = new Map(products.map((product) => [product.sku, product]));
  const expectedByBarcode = new Map(
    products.map((product) => [product.barcode, product])
  );
  const expectedBySeedKey = new Map(
    products.map((product) => [product.seedKey, product])
  );

  for (const existing of existingProducts) {
    const expectedByExistingSku = expectedBySku.get(existing.sku);
    const expectedByExistingBarcode = expectedByBarcode.get(existing.barcode);
    const expectedByExistingSeedKey = expectedBySeedKey.get(existing.seedKey);
    if (
      (!expectedByExistingSku &&
        !expectedByExistingBarcode &&
        !expectedByExistingSeedKey) ||
      (expectedByExistingSeedKey &&
        (existing.sku !== expectedByExistingSeedKey.sku ||
          existing.barcode !== expectedByExistingSeedKey.barcode)) ||
      (expectedByExistingSku &&
        existing.seedKey !== expectedByExistingSku.seedKey) ||
      (expectedByExistingBarcode &&
        existing.seedKey !== expectedByExistingBarcode.seedKey)
    ) {
      throw new Error(
        `Refusing to overwrite existing product '${existing.sku}'. Resolve the SKU/barcode collision first.`
      );
    }
  }
};

export const buildSeedImageBackfillOperations = (products = seedProducts) =>
  products.map((product) => ({
    updateOne: {
      filter: {
        seedKey: product.seedKey,
        imageUrl: { $in: ["", null] },
        cloudinaryPublicId: { $in: ["", null] }
      },
      update: { $set: { imageUrl: product.imageUrl } },
      upsert: false
    }
  }));

const assertNoUserProductCollisions = async () => {
  const existingProducts = await Product.find({
    $or: [
      { sku: { $in: seedProducts.map(({ sku }) => sku) } },
      { barcode: { $in: seedProducts.map(({ barcode }) => barcode) } },
      { seedKey: { $in: seedProducts.map(({ seedKey }) => seedKey) } }
    ]
  })
    .select("+seedKey")
    .lean();
  validateSeedProductIdentityMatches(existingProducts);
};

const loadSeedProducts = async (categoriesBySlug) => {
  await Product.bulkWrite(
    seedProducts.map((product) => ({
      updateOne: {
        filter: { seedKey: product.seedKey },
        update: {
          $setOnInsert: {
            name: product.name,
            sku: product.sku,
            barcode: product.barcode,
            categoryId: categoriesBySlug.get(product.categorySlug),
            brand: product.brand,
            description: product.description,
            costPrice: product.costPrice,
            sellingPrice: product.sellingPrice,
            gstRate: product.gstRate,
            unit: product.unit,
            imageUrl: product.imageUrl,
            cloudinaryPublicId: "",
            minStockLevel: product.minStockLevel,
            totalStock: 0,
            isActive: false,
            seedKey: product.seedKey,
            seedState: "pending"
          }
        },
        upsert: true
      }
    })),
    { ordered: true }
  );

  await Product.bulkWrite(buildSeedImageBackfillOperations(), { ordered: true });

  const products = await Product.find({
    seedKey: { $in: seedProducts.map(({ seedKey }) => seedKey) }
  })
    .select("+seedKey +seedState")
    .lean();
  if (products.length !== seedProducts.length) {
    throw new Error(
      `Expected ${seedProducts.length} seed-owned products but found ${products.length}.`
    );
  }
  return products;
};

const checkPendingProductsAreUnused = async (products) => {
  const pendingProducts = products.filter(
    (product) => product.seedState === "pending"
  );
  for (const product of pendingProducts) {
    if (product.isActive || product.totalStock !== 0) {
      throw new Error(
        `Pending seed product '${product.sku}' was modified. Refusing to change its stock state.`
      );
    }
  }
  if (pendingProducts.length === 0) return;

  const pendingIds = pendingProducts.map(({ _id }) => _id);
  const [saleProductIds, movementProductIds] = await Promise.all([
    Sale.distinct("items.productId", { "items.productId": { $in: pendingIds } }),
    StockMovement.distinct("productId", { productId: { $in: pendingIds } })
  ]);
  const usedProductIds = new Set(
    [...saleProductIds, ...movementProductIds].map((id) => id.toString())
  );
  for (const product of pendingProducts) {
    if (usedProductIds.has(product._id.toString())) {
      throw new Error(
        `Pending seed product '${product.sku}' has sales or stock movements. Manual reconciliation is required.`
      );
    }
  }
};

const createMissingPendingBatches = async (products) => {
  const sequenceBySeedKey = new Map(
    seedProducts.map((product, index) => [product.seedKey, index + 1])
  );
  const pendingProducts = products.filter(
    (product) => product.seedState === "pending"
  );
  if (pendingProducts.length === 0) return 0;

  const plannedBatches = pendingProducts.flatMap((product) =>
    buildSeedBatches(
      {
        ...product,
        ...seedProducts.find((seed) => seed.seedKey === product.seedKey)
      },
      sequenceBySeedKey.get(product.seedKey)
    )
  );
  const existingBatches = await InventoryBatch.find({
    productId: { $in: pendingProducts.map(({ _id }) => _id) }
  }).lean();
  const plannedByIdentity = new Map(
    plannedBatches.map((batch) => [
      `${batch.productId}:${batch.batchNo}`,
      batch
    ])
  );
  const existingByIdentity = new Map(
    existingBatches.map((batch) => [
      `${batch.productId}:${batch.batchNo}`,
      batch
    ])
  );

  for (const batch of existingBatches) {
    const planned = plannedByIdentity.get(`${batch.productId}:${batch.batchNo}`);
    if (
      !planned ||
      batch.quantity !== planned.quantity ||
      batch.purchasePrice !== planned.purchasePrice ||
      batch.status !== "active" ||
      (batch.expiryDate && batch.expiryDate <= new Date())
    ) {
      throw new Error(
        `Pending product batch '${batch.batchNo}' has unexpected data. Manual reconciliation is required.`
      );
    }
  }

  const missingBatches = plannedBatches.filter(
    (batch) => !existingByIdentity.has(`${batch.productId}:${batch.batchNo}`)
  );
  if (missingBatches.length > 0) {
    const result = await InventoryBatch.bulkWrite(
      missingBatches.map((batch) => ({
        updateOne: {
          filter: { productId: batch.productId, batchNo: batch.batchNo },
          update: { $setOnInsert: batch },
          upsert: true
        }
      })),
      { ordered: true }
    );
    return result.upsertedCount;
  }
  return 0;
};

const finalizePendingProducts = async (products) => {
  const productDataBySeedKey = new Map(
    seedProducts.map((product, index) => [
      product.seedKey,
      { ...product, sequence: index + 1 }
    ])
  );
  const batches = await InventoryBatch.find({
    productId: { $in: products.map(({ _id }) => _id) }
  }).lean();
  const batchesByProductId = new Map();
  for (const batch of batches) {
    const key = batch.productId.toString();
    const entries = batchesByProductId.get(key) || [];
    entries.push(batch);
    batchesByProductId.set(key, entries);
  }

  let finalizedCount = 0;
  for (const product of products) {
    const productBatches = batchesByProductId.get(product._id.toString()) || [];
    const batchTotal = productBatches.reduce(
      (sum, batch) => sum + batch.quantity,
      0
    );

    if (product.seedState === "complete") {
      if (batchTotal !== product.totalStock) {
        throw new Error(
          `Seed product '${product.sku}' has ${product.totalStock} units but its batches total ${batchTotal}. Reconcile before rerunning.`
        );
      }
      continue;
    }
    if (product.seedState !== "pending") {
      throw new Error(`Seed product '${product.sku}' has an unknown seed state.`);
    }

    const seedProduct = productDataBySeedKey.get(product.seedKey);
    const expectedBatches = buildSeedBatches(
      { ...product, ...seedProduct },
      seedProduct.sequence
    );
    const expectedBatchNos = new Set(
      expectedBatches.map(({ batchNo }) => batchNo)
    );
    if (
      productBatches.length !== expectedBatches.length ||
      productBatches.some((batch) => !expectedBatchNos.has(batch.batchNo)) ||
      batchTotal !== getSeedStockTotal(seedProduct.sequence)
    ) {
      throw new Error(
        `Pending seed product '${product.sku}' does not have its complete expected batch set.`
      );
    }

    const result = await Product.updateOne(
      {
        _id: product._id,
        seedKey: product.seedKey,
        seedState: "pending",
        isActive: false,
        totalStock: 0
      },
      {
        $set: {
          totalStock: batchTotal,
          isActive: true,
          seedState: "complete"
        }
      }
    );
    if (result.matchedCount !== 1) {
      throw new Error(
        `Seed product '${product.sku}' changed during initialization. Rerun after reviewing its stock.`
      );
    }
    finalizedCount += 1;
  }

  return finalizedCount;
};

export const seedSupermarketProducts = async () => {
  const summary = validateSeedData();
  await assertNoUserProductCollisions();
  const { categoriesBySlug, createdCount: categoriesCreated } =
    await ensureCategories();
  const products = await loadSeedProducts(categoriesBySlug);
  await checkPendingProductsAreUnused(products);
  const batchesCreated = await createMissingPendingBatches(products);
  const productsFinalized = await finalizePendingProducts(products);

  return {
    ...summary,
    categoriesCreated,
    productsFinalized,
    productsAlreadySeeded: products.length - productsFinalized,
    batchesCreated
  };
};

const main = async () => {
  if (!process.argv.includes("--confirm")) {
    throw new Error(
      "No database changes were made. Rerun explicitly with --confirm to seed products."
    );
  }

  const result = await connectDB();
  if (!result.connected || mongoose.connection.readyState !== 1) {
    throw new Error(
      "MongoDB is not configured. Add a valid MONGODB_URI to backend/.env before seeding."
    );
  }

  try {
    const summary = await seedSupermarketProducts();
    console.log("SmartMart sample supermarket catalog is ready:", summary);
  } finally {
    await disconnectDB();
  }
};

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error("Supermarket seed failed:", error.message);
    process.exitCode = 1;
  });
}
