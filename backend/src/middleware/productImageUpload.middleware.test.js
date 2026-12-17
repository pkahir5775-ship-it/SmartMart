import assert from "node:assert/strict";
import express from "express";
import { after, before, test } from "node:test";
import { parseProductImageUpload, MAX_PRODUCT_IMAGE_SIZE } from "./productImageUpload.middleware.js";
import { ROLES } from "../constants/roles.js";
import { requireStoreManagement } from "./role.middleware.js";

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.post("/upload", parseProductImageUpload, (req, res) => {
    res.status(201).json({
      mimetype: req.file.mimetype,
      buffer: req.file.buffer.toString("base64")
    });
  });
  app.use((error, _req, res, _next) => {
    res.status(error.statusCode || 500).json({ message: error.message });
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
});

const uploadImage = async ({ content, mimetype = "image/png", filename = "product.png" }) => {
  const formData = new FormData();
  formData.append("image", new Blob([content], { type: mimetype }), filename);
  const response = await fetch(`${baseUrl}/upload`, {
    method: "POST",
    body: formData
  });
  return { status: response.status, body: await response.json() };
};

test("accepts a supported image with a matching file signature", async () => {
  const png = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x00
  ]);
  const result = await uploadImage({ content: png });

  assert.equal(result.status, 201);
  assert.equal(result.body.mimetype, "image/png");
  assert.deepEqual(Buffer.from(result.body.buffer, "base64"), png);
});

test("rejects a file with a spoofed image MIME type", async () => {
  const result = await uploadImage({
      content: Buffer.from("not an image"),
      mimetype: "image/png"
    });

  assert.equal(result.status, 400);
});

test("rejects unsupported image formats and files above the size limit", async () => {
  const unsupported = await uploadImage({
      content: Buffer.from("text"),
      mimetype: "text/plain",
      filename: "product.txt"
    });
  assert.equal(unsupported.status, 400);

  const oversized = await uploadImage({
      content: Buffer.alloc(MAX_PRODUCT_IMAGE_SIZE + 1, 0)
    });
  assert.equal(oversized.status, 413);
});

test("allows only Admin and StoreManager through product management authorization", () => {
  for (const role of [ROLES.ADMIN, ROLES.STORE_MANAGER]) {
    let receivedError;
    requireStoreManagement({ user: { role } }, {}, (error) => {
      receivedError = error;
    });
    assert.equal(receivedError, undefined);
  }

  let cashierError;
  requireStoreManagement(
    { user: { role: ROLES.CASHIER } },
    {},
    (error) => {
      cashierError = error;
    }
  );
  assert.equal(cashierError.statusCode, 403);
});

test("reports a configuration error instead of attempting an unsigned upload", async () => {
  process.env.CLOUDINARY_CLOUD_NAME = "your_cloudinary_cloud_name";
  process.env.CLOUDINARY_API_KEY = "your_cloudinary_api_key";
  process.env.CLOUDINARY_API_SECRET = "your_cloudinary_api_secret";

  const { uploadProductImage } = await import("../services/cloudinary.service.js");
  await assert.rejects(uploadProductImage(Buffer.from("image")), {
    statusCode: 503,
    message: "Product image uploads are not configured. Add Cloudinary credentials to backend/.env."
  });
});
