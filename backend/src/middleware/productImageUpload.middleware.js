import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

export const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024;

const supportedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PRODUCT_IMAGE_SIZE,
    files: 1
  },
  fileFilter: (_req, file, callback) => {
    if (!supportedImageTypes.has(file.mimetype)) {
      callback(new ApiError(400, "Only JPEG, PNG, and WebP images are supported."));
      return;
    }
    callback(null, true);
  }
}).single("image");

const hasValidImageSignature = ({ buffer, mimetype }) => {
  if (mimetype === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === "image/png") {
    return buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  }
  if (mimetype === "image/webp") {
    return (
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
};

export const parseProductImageUpload = (req, res, next) => {
  upload(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        next(new ApiError(413, "Product image must be 5 MB or smaller."));
        return;
      }
      next(new ApiError(400, "Product image upload contains an invalid file field."));
      return;
    }
    if (error) {
      next(error);
      return;
    }
    if (!req.file) {
      next(new ApiError(400, "Select a product image to upload."));
      return;
    }
    if (!hasValidImageSignature(req.file)) {
      next(new ApiError(400, "The selected file is not a valid JPEG, PNG, or WebP image."));
      return;
    }
    next();
  });
};
