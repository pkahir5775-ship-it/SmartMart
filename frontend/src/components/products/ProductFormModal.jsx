import { useEffect, useState } from "react";
import {
  AlertCircle,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Trash2
} from "lucide-react";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { Select } from "../common/Select";
import { Button } from "../common/Button";

const GST_OPTIONS = [
  { value: "0", label: "0% GST (Exempt)" },
  { value: "5", label: "5% GST" },
  { value: "12", label: "12% GST" },
  { value: "18", label: "18% GST" },
  { value: "28", label: "28% GST" }
];

const UNIT_OPTIONS = [
  { value: "pcs", label: "Pieces (pcs)" },
  { value: "kg", label: "Kilogram (kg)" },
  { value: "g", label: "Gram (g)" },
  { value: "l", label: "Litre (l)" },
  { value: "ml", label: "Millilitre (ml)" },
  { value: "pack", label: "Pack" },
  { value: "box", label: "Box" },
  { value: "dozen", label: "Dozen" }
];

const getInitialForm = (initialProduct, categories) =>
  initialProduct
    ? {
        name: initialProduct.name || "",
        sku: initialProduct.sku || "",
        barcode: initialProduct.barcode || "",
        categoryId:
          initialProduct.categoryId?._id || initialProduct.categoryId || "",
        brand: initialProduct.brand || "",
        description: initialProduct.description || "",
        costPrice: String(initialProduct.costPrice ?? ""),
        sellingPrice: String(initialProduct.sellingPrice ?? ""),
        gstRate: String(initialProduct.gstRate ?? "0"),
        unit: initialProduct.unit || "pcs",
        minStockLevel: String(initialProduct.minStockLevel ?? "10"),
        imageUrl: initialProduct.imageUrl || "",
        cloudinaryPublicId: initialProduct.cloudinaryPublicId || "",
        isActive: initialProduct.isActive ?? true
      }
    : {
        name: "",
        sku: "",
        barcode: "",
        categoryId: categories[0]?._id || "",
        brand: "",
        description: "",
        costPrice: "",
        sellingPrice: "",
        gstRate: "0",
        unit: "pcs",
        minStockLevel: "10",
        imageUrl: "",
        cloudinaryPublicId: "",
        isActive: true
      };

const ProductFormBody = ({
  onClose,
  onSubmit,
  categories,
  initialProduct,
  submitting
}) => {
  const isEditing = Boolean(initialProduct);
  const [form, setForm] = useState(() => getInitialForm(initialProduct, categories));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [selectedImageFile, setSelectedImageFile] = useState(null);
  const [localImagePreview, setLocalImagePreview] = useState("");
  const [imageError, setImageError] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(
    () => () => {
      if (localImagePreview) URL.revokeObjectURL(localImagePreview);
    },
    [localImagePreview]
  );

  const setField = (field) => (event) => {
    const value =
      event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((prev) => ({
      ...prev,
      [field]: value,
      ...(field === "imageUrl" && value !== prev.imageUrl
        ? { cloudinaryPublicId: "" }
        : {})
    }));
    if (field === "imageUrl" && value !== form.imageUrl) {
      setSelectedImageFile(null);
      setLocalImagePreview("");
      setImagePreviewError(false);
      setImageError("");
    }
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
    if (serverError) setServerError("");
  };

  const handleImageSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError("Image must be 5 MB or smaller.");
      return;
    }

    setImageError("");
    setImagePreviewError(false);
    setSelectedImageFile(file);
    setLocalImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    setSelectedImageFile(null);
    setLocalImagePreview("");
    setImagePreviewError(false);
    setImageError("");
    setForm((prev) => ({
      ...prev,
      imageUrl: "",
      cloudinaryPublicId: ""
    }));
  };

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) {
      next.name = "Product name must be at least 2 characters";
    }
    if (!/^[A-Za-z0-9-_]{2,40}$/.test(form.sku.trim())) {
      next.sku = "SKU must be 2–40 characters (letters, numbers, -, _)";
    }
    if (form.barcode.trim() && !/^[A-Za-z0-9-_]{4,64}$/.test(form.barcode.trim())) {
      next.barcode = "Barcode must be 4–64 characters (letters, numbers, -, _)";
    }
    if (!form.categoryId) {
      next.categoryId = "Please select a category";
    }
    if (form.costPrice === "" || Number(form.costPrice) < 0 || Number.isNaN(Number(form.costPrice))) {
      next.costPrice = "Cost price must be 0 or greater";
    }
    if (
      form.sellingPrice === "" ||
      Number(form.sellingPrice) < 0 ||
      Number.isNaN(Number(form.sellingPrice))
    ) {
      next.sellingPrice = "Selling price must be 0 or greater";
    }
    if (
      form.minStockLevel === "" ||
      Number(form.minStockLevel) < 0 ||
      !Number.isInteger(Number(form.minStockLevel))
    ) {
      next.minStockLevel = "Minimum stock must be a whole number (0 or more)";
    }
    if (
      form.imageUrl.trim() &&
      !/^https?:\/\/.+/i.test(form.imageUrl.trim()) &&
      !/^\/product-images\/[A-Za-z0-9_-]+\.svg$/.test(form.imageUrl.trim())
    ) {
      next.imageUrl = "Use an HTTP(S) URL or a local product image path.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !validate()) return;

    setServerError("");
    setImageError("");
    setUploadProgress(0);
    try {
      await onSubmit({
        name: form.name.trim(),
        sku: form.sku.trim().toUpperCase(),
        barcode: form.barcode.trim(),
        categoryId: form.categoryId,
        brand: form.brand.trim(),
        description: form.description.trim(),
        costPrice: Number(form.costPrice),
        sellingPrice: Number(form.sellingPrice),
        gstRate: Number(form.gstRate),
        unit: form.unit,
        minStockLevel: Number(form.minStockLevel),
        imageUrl: form.imageUrl.trim(),
        cloudinaryPublicId: form.cloudinaryPublicId,
        imageFile: selectedImageFile,
        isActive: form.isActive
      },
      (event) => {
        if (event.total) {
          setUploadProgress(Math.round((event.loaded / event.total) * 100));
        }
      }
    );
    } catch (err) {
      setServerError(err.message || "Failed to save product");
      if (Array.isArray(err.errors) && err.errors.length > 0) {
        const backendFieldErrors = {};
        err.errors.forEach((item) => {
          if (item.field) backendFieldErrors[item.field] = item.message;
        });
        setErrors((prev) => ({ ...prev, ...backendFieldErrors }));
      }
    }
  };

  const categoryOptions = categories.map((cat) => ({
    value: cat._id,
    label: cat.isActive ? cat.name : `${cat.name} (Inactive)`
  }));

  return (
    <>
      {serverError && (
        <div
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="productName"
            label="Product Name *"
            placeholder="e.g., Amul Gold Milk 1L"
            value={form.name}
            onChange={setField("name")}
            error={errors.name}
          />
          <Select
            id="productCategory"
            label="Category *"
            placeholder="Select a category"
            value={form.categoryId}
            onChange={setField("categoryId")}
            options={categoryOptions}
            error={errors.categoryId}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            id="productSku"
            label="SKU *"
            placeholder="e.g., DRY-1001"
            value={form.sku}
            onChange={setField("sku")}
            error={errors.sku}
          />
          <Input
            id="productBarcode"
            label="Barcode (Optional)"
            placeholder="e.g., 8901262010016"
            value={form.barcode}
            onChange={setField("barcode")}
            error={errors.barcode}
          />
          <Input
            id="productBrand"
            label="Brand"
            placeholder="e.g., Amul"
            value={form.brand}
            onChange={setField("brand")}
            error={errors.brand}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            id="productCostPrice"
            type="number"
            step="0.01"
            min="0"
            label="Cost Price (₹) *"
            placeholder="0.00"
            value={form.costPrice}
            onChange={setField("costPrice")}
            error={errors.costPrice}
          />
          <Input
            id="productSellingPrice"
            type="number"
            step="0.01"
            min="0"
            label="Selling Price (₹) *"
            placeholder="0.00"
            value={form.sellingPrice}
            onChange={setField("sellingPrice")}
            error={errors.sellingPrice}
          />
          <Select
            id="productGstRate"
            label="GST % *"
            value={form.gstRate}
            onChange={setField("gstRate")}
            options={GST_OPTIONS}
          />
          <Select
            id="productUnit"
            label="Unit *"
            value={form.unit}
            onChange={setField("unit")}
            options={UNIT_OPTIONS}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            id="productMinStock"
            type="number"
            min="0"
            step="1"
            label="Min Stock Level *"
            value={form.minStockLevel}
            onChange={setField("minStockLevel")}
            error={errors.minStockLevel}
          />
          <div className="sm:col-span-2">
            <Input
              id="productImageUrl"
              label="Product Image URL (Optional)"
              placeholder="https://example.com/product.jpg"
              value={form.imageUrl}
              onChange={setField("imageUrl")}
              error={errors.imageUrl}
            />
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">Upload product image</p>
              <p className="mt-1 text-xs text-slate-500">
                JPEG, PNG, or WebP · maximum 5 MB
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-50">
              <ImagePlus className="h-4 w-4" />
              Choose image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageSelection}
                disabled={submitting}
                className="sr-only"
                aria-label="Choose a product image"
              />
            </label>
          </div>
          {imageError && (
            <p className="flex items-start gap-2 text-sm text-rose-700" role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {imageError}
            </p>
          )}
          {selectedImageFile && submitting && (
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-600">
                <span>Uploading image…</span>
                <span>{uploadProgress}%</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-slate-200"
                role="progressbar"
                aria-label="Image upload progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
              >
                <div
                  className="h-full rounded-full bg-indigo-600 transition-[width]"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {(localImagePreview || (form.imageUrl.trim() && !errors.imageUrl)) && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
            {!imagePreviewError ? (
              <img
                src={localImagePreview || form.imageUrl.trim()}
                alt="Product preview"
                onError={() => setImagePreviewError(true)}
                className="h-12 w-12 rounded-lg border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-200 text-slate-500">
                <ImageIcon className="h-5 w-5" />
              </div>
            )}
            <p className="min-w-0 flex-1 text-xs text-slate-500">
              {imagePreviewError
                ? "Could not preview this image."
                : selectedImageFile
                  ? `${selectedImageFile.name} · ready to upload`
                  : "Current product image"}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRemoveImage}
              disabled={submitting}
            >
              <Trash2 className="h-4 w-4" />
              Remove image
            </Button>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="productDescription"
            className="block text-sm font-medium text-slate-700"
          >
            Description
          </label>
          <textarea
            id="productDescription"
            rows={2}
            placeholder="Optional product notes or pack details"
            value={form.description}
            onChange={setField("description")}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={setField("isActive")}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Active product (available for catalog &amp; billing)</span>
        </label>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Create Product"}
          </Button>
        </div>
      </form>
    </>
  );
};

export const ProductFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  categories = [],
  initialProduct = null,
  submitting = false
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title={initialProduct ? "Edit Product" : "Add New Product"}
      maxWidth="max-w-2xl"
    >
      {isOpen && (
        <ProductFormBody
          key={initialProduct?._id || "new-product"}
          onClose={onClose}
          onSubmit={onSubmit}
          categories={categories}
          initialProduct={initialProduct}
          submitting={submitting}
        />
      )}
    </Modal>
  );
};
