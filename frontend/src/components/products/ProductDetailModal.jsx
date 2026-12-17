import { Barcode } from "lucide-react";
import { Modal } from "../common/Modal";
import { Badge } from "../common/Badge";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDate } from "../../utils/formatDate";
import { SafeProductImage } from "./SafeProductImage";

export const ProductDetailModal = ({ product, onClose }) => {
  const margin =
    product && product.sellingPrice > 0
      ? product.sellingPrice - product.costPrice
      : 0;

  return (
    <Modal
      isOpen={Boolean(product)}
      onClose={onClose}
      title="Product Details"
      maxWidth="max-w-lg"
    >
      {product && (
        <div className="space-y-4">
          <div className="flex items-start gap-4">
            <SafeProductImage
              src={product.imageUrl}
              alt={product.name}
              className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover"
              fallbackClassName="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"
              iconClassName="h-7 w-7"
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-bold text-slate-900">{product.name}</h4>
                <Badge tone={product.isActive ? "success" : "neutral"}>
                  {product.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {product.categoryId?.name || "Uncategorized"}
                {product.brand ? ` • ${product.brand}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-medium text-slate-700">
                  SKU: {product.sku}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                  <Barcode className="h-3.5 w-3.5 text-slate-500" />
                  {product.barcode || "No barcode"}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Cost Price</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatCurrency(product.costPrice)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Selling Price</p>
              <p className="mt-1 text-sm font-bold text-indigo-700">
                {formatCurrency(product.sellingPrice)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Margin / Unit</p>
              <p className="mt-1 text-sm font-bold text-emerald-700">
                {formatCurrency(margin)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs text-slate-500">GST &amp; Unit</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">
                {product.gstRate}% • {product.unit}
              </p>
            </div>
          </div>

          {product.description && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Description
              </p>
              <p className="mt-1 text-slate-700">{product.description}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500">
            <span>Min Stock Threshold: {product.minStockLevel} {product.unit}</span>
            <span>Updated: {formatDate(product.updatedAt)}</span>
          </div>
        </div>
      )}
    </Modal>
  );
};
