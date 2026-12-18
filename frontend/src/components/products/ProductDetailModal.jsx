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
              className="h-16 w-16 shrink-0 rounded-card border border-outline object-cover"
              fallbackClassName="flex h-16 w-16 shrink-0 items-center justify-center rounded-card bg-primary-50 text-primary-600"
              iconClassName="h-7 w-7"
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-bold text-content">{product.name}</h4>
                <Badge tone={product.isActive ? "success" : "neutral"}>
                  {product.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-content-muted">
                {product.categoryId?.name || "Uncategorized"}
                {product.brand ? ` • ${product.brand}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                <span className="rounded-control bg-surface-muted px-2 py-0.5 font-mono font-medium text-content">
                  SKU: {product.sku}
                </span>
                <span className="inline-flex items-center gap-1 rounded-control bg-surface-muted px-2 py-0.5 font-mono text-content">
                  <Barcode className="h-3.5 w-3.5 text-content-muted" />
                  {product.barcode || "No barcode"}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Cost Price</p>
              <p className="mt-1 text-sm font-bold text-content tabular-nums">
                {formatCurrency(product.costPrice)}
              </p>
            </div>
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Selling Price</p>
              <p className="mt-1 text-sm font-bold text-primary-700 tabular-nums">
                {formatCurrency(product.sellingPrice)}
              </p>
            </div>
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Margin / Unit</p>
              <p className="mt-1 text-sm font-bold text-success-700 tabular-nums">
                {formatCurrency(margin)}
              </p>
            </div>
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">GST &amp; Unit</p>
              <p className="mt-1 text-sm font-semibold text-content tabular-nums">
                {product.gstRate}% • {product.unit}
              </p>
            </div>
          </div>

          {product.description && (
            <div className="rounded-card border border-outline bg-surface-muted/70 p-3.5 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-content-muted">
                Description
              </p>
              <p className="mt-1 text-content">{product.description}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-3 text-xs text-content-muted">
            <span>Min Stock Threshold: {product.minStockLevel} {product.unit}</span>
            <span>Updated: {formatDate(product.updatedAt)}</span>
          </div>
        </div>
      )}
    </Modal>
  );
};
