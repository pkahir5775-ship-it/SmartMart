import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { env, isConfiguredValue } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

const PRODUCT_IMAGE_PREFIX = "SmartMart/products/";

const getConfiguredCloudinary = () => {
  const credentials = [
    env.cloudinaryCloudName,
    env.cloudinaryApiKey,
    env.cloudinaryApiSecret
  ];
  if (!credentials.every(isConfiguredValue)) {
    throw new ApiError(
      503,
      "Product image uploads are not configured. Add Cloudinary credentials to backend/.env."
    );
  }

  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true
  });
  return cloudinary;
};

export const isProductCloudinaryPublicId = (publicId) =>
  typeof publicId === "string" &&
  /^SmartMart\/products\/[A-Za-z0-9_-]+$/.test(publicId);

export const validateCloudinaryImageReference = (imageUrl, publicId) => {
  if (!isProductCloudinaryPublicId(publicId)) {
    throw new ApiError(400, "Cloudinary product image ID is invalid.");
  }

  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    throw new ApiError(400, "Cloudinary product image URL is invalid.");
  }

  if (
    url.protocol !== "https:" ||
    url.hostname !== "res.cloudinary.com" ||
    !url.pathname.includes("/image/upload/") ||
    !url.pathname.includes(publicId)
  ) {
    throw new ApiError(400, "Product image URL does not match its Cloudinary asset.");
  }

  if (
    isConfiguredValue(env.cloudinaryCloudName) &&
    !url.pathname.startsWith(`/${env.cloudinaryCloudName}/`)
  ) {
    throw new ApiError(400, "Product image belongs to a different Cloudinary account.");
  }
};

export const uploadProductImage = async (buffer) => {
  const client = getConfiguredCloudinary();
  const publicId = `${PRODUCT_IMAGE_PREFIX}${randomUUID()}`;

  const result = await new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: "image",
        allowed_formats: ["jpg", "png", "webp"]
      },
      (error, uploaded) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(uploaded);
      }
    );
    stream.end(buffer);
  }).catch((error) => {
    console.error("Cloudinary product image upload failed:", error.message);
    throw new ApiError(502, "Cloudinary could not upload the product image.");
  });

  if (
    !result?.secure_url ||
    !isProductCloudinaryPublicId(result.public_id)
  ) {
    throw new ApiError(502, "Cloudinary returned an invalid product image response.");
  }

  return {
    imageUrl: result.secure_url,
    cloudinaryPublicId: result.public_id
  };
};

export const destroyProductImage = async (publicId) => {
  if (!isProductCloudinaryPublicId(publicId)) {
    throw new ApiError(400, "Cloudinary product image ID is invalid.");
  }

  const client = getConfiguredCloudinary();
  const result = await client.uploader.destroy(publicId, {
    invalidate: true,
    resource_type: "image"
  });

  if (!["ok", "not found"].includes(result?.result)) {
    throw new ApiError(502, "Cloudinary could not remove the product image.");
  }
};
