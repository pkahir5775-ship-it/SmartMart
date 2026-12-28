import mongoose from "mongoose";
import { performance } from "node:perf_hooks";
import { Category } from "../src/models/Category.js";
import { Product } from "../src/models/Product.js";
import {
  closePerformanceDatabase,
  connectPerformanceDatabase,
  parseLongOption,
  PERFORMANCE_DATASET_VERSION,
  redactErrorMessage
} from "./performanceMongoDb.js";

const CATEGORY_NAMES = [
  "Beverages",
  "Dairy and Eggs",
  "Bakery",
  "Fresh Produce",
  "Grains and Rice",
  "Snacks",
  "Tea and Coffee",
  "Household",
  "Personal Care",
  "Frozen Foods",
  "Cooking Essentials",
  "Breakfast Foods",
  "Canned Goods",
  "Pet Supplies",
  "Baby Care",
  "Health Foods",
  "Cleaning Supplies",
  "Packaged Foods",
  "Spices",
  "Confectionery"
];
const BRANDS = [
  "Northstar Foods",
  "Green Valley",
  "Harvest Home",
  "Daily Choice",
  "Sunrise Pantry",
  "Riverbend Market",
  "Meadow Farms",
  "Golden Grove"
];
const PRODUCT_NAMES = [
  "Basmati Rice",
  "Black Tea",
  "Ground Coffee",
  "Whole Wheat Flour",
  "Tomato Soup",
  "Olive Oil",
  "Mixed Lentils",
  "Cocoa Biscuits",
  "Almond Butter",
  "Corn Flakes",
  "Pasta Spirals",
  "Coconut Water"
];
const UNITS = ["pcs", "kg", "g", "l", "ml", "pack", "box", "dozen"];
const GST_RATES = [0, 5, 12, 18, 28];
const BATCH_SIZE = 1000;

const parseSize = (args) => {
  const value = Number(parseLongOption(args, "size"));
  if (![1000, 10000, 50000, 100000].includes(value)) {
    throw new Error("--size must be 1000, 10000, 50000, or 100000.");
  }
  return value;
};

const categoryIdFor = (index) =>
  new mongoose.Types.ObjectId(index.toString(16).padStart(24, "0"));

const buildCategory = (name, index) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const now = new Date("2025-01-01T00:00:00.000Z");
  return {
    _id: categoryIdFor(index + 1),
    name,
    slug,
    description: `Deterministic performance test category ${name}.`,
    imageUrl: "",
    isActive: index % 7 !== 6,
    createdAt: now,
    updatedAt: now
  };
};

const buildProduct = (index, categories) => {
  const sequence = index + 1;
  const matchedName =
    index % 10 === 0
      ? "Organic Oat Milk 1L"
      : `${PRODUCT_NAMES[index % PRODUCT_NAMES.length]} ${
          ["500g", "1kg", "750ml", "12 pack"][index % 4]
        }`;
  const createdAt = new Date(Date.UTC(2025, 0, 1) + index * 1000);
  const costPrice = 15 + ((index * 17) % 850) / 10;

  return {
    name: matchedName,
    description: `Performance fixture item ${sequence} for isolated search tests.`,
    sku: `PF-${String(sequence).padStart(6, "0")}`,
    barcode: `SM${String(sequence).padStart(12, "0")}`,
    categoryId: categories[index % categories.length]._id,
    brand: BRANDS[index % BRANDS.length],
    costPrice,
    sellingPrice: Number((costPrice * 1.25).toFixed(2)),
    gstRate: GST_RATES[index % GST_RATES.length],
    unit: UNITS[index % UNITS.length],
    imageUrl: "",
    cloudinaryPublicId: "",
    minStockLevel: 10,
    totalStock: index % 120,
    isActive: index % 10 !== 0,
    seedKey: `${PERFORMANCE_DATASET_VERSION}-${String(sequence).padStart(6, "0")}`,
    seedState: "complete",
    createdAt,
    updatedAt: createdAt
  };
};

const main = async () => {
  const args = process.argv.slice(2);
  const size = parseSize(args);
  const phase = parseLongOption(args, "phase", "baseline");
  if (!["baseline", "after"].includes(phase)) {
    throw new Error("--phase must be baseline or after.");
  }

  const startedAt = performance.now();
  const { db, databaseName } = await connectPerformanceDatabase({
    phase,
    size,
    initializeIfEmpty: true
  });

  const categoriesCollection = db.collection(Category.collection.name);
  const productsCollection = db.collection(Product.collection.name);
  const existingProducts = await productsCollection.countDocuments();
  if (existingProducts > size) {
    throw new Error("The test database contains more products than this dataset size; no data was changed.");
  }
  const unownedProducts = await productsCollection.countDocuments({
    seedKey: { $not: /^smartmart-products-v1-/ }
  });
  if (unownedProducts > 0) {
    throw new Error("The test database contains products not created by this benchmark; no data was changed.");
  }
  const existingCategories = await categoriesCollection.countDocuments();
  if (existingCategories > CATEGORY_NAMES.length) {
    throw new Error("The test database contains unexpected categories; no data was changed.");
  }

  await Category.createIndexes();
  await Product.createIndexes();

  const categories = CATEGORY_NAMES.map(buildCategory);
  await categoriesCollection.bulkWrite(
    categories.map((category) => ({
      updateOne: {
        filter: { _id: category._id },
        update: { $setOnInsert: category },
        upsert: true
      }
    })),
    { ordered: true }
  );
  for (const category of categories) {
    const stored = await categoriesCollection.findOne({ _id: category._id });
    if (!stored || stored.name !== category.name || stored.slug !== category.slug) {
      throw new Error("A seeded category did not match the deterministic fixture.");
    }
  }

  let upsertedCount = 0;
  for (let start = 0; start < size; start += BATCH_SIZE) {
    const end = Math.min(start + BATCH_SIZE, size);
    const operations = Array.from({ length: end - start }, (_, offset) => {
      const product = buildProduct(start + offset, categories);
      return {
        updateOne: {
          filter: { seedKey: product.seedKey },
          update: { $setOnInsert: product },
          upsert: true
        }
      };
    });
    const result = await productsCollection.bulkWrite(operations, { ordered: false });
    upsertedCount += result.upsertedCount || 0;
  }

  const finalCount = await productsCollection.countDocuments();
  if (finalCount !== size) {
    throw new Error(`Expected ${size} owned products, found ${finalCount}.`);
  }
  const indexes = await productsCollection.indexes();
  console.log(
    JSON.stringify({
      databaseName,
      phase,
      requestedSize: size,
      existingProducts,
      upsertedCount,
      finalProductCount: finalCount,
      categoryCount: categories.length,
      indexNames: indexes.map((index) => index.name),
      elapsedMs: Number((performance.now() - startedAt).toFixed(2))
    })
  );
};

main()
  .catch((error) => {
    console.error(
      `Product performance seeding stopped safely (${error.name || "Error"}): ${redactErrorMessage(error)}`
    );
    process.exitCode = 1;
  })
  .finally(closePerformanceDatabase);
