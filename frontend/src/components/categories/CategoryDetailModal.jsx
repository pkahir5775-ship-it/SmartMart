import { FolderTree } from "lucide-react";
import { Modal } from "../common/Modal";
import { Badge } from "../common/Badge";
import { formatDate } from "../../utils/formatDate";

export const CategoryDetailModal = ({ category, onClose }) => {
  return (
    <Modal
      isOpen={Boolean(category)}
      onClose={onClose}
      title="Category Details"
      maxWidth="max-w-md"
    >
      {category && (
        <div className="space-y-4">
          <div className="flex items-center gap-3.5">
            {category.imageUrl ? (
              <img
                src={category.imageUrl}
                alt={category.name}
                className="h-14 w-14 rounded-card border border-outline object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-card bg-primary-50 text-primary-600">
                <FolderTree className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <h4 className="truncate text-base font-bold text-content">
                {category.name}
              </h4>
              <p className="text-xs text-content-muted">Slug: {category.slug}</p>
              <div className="mt-1.5">
                <Badge tone={category.isActive ? "success" : "neutral"}>
                  {category.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>
            </div>
          </div>

          <div className="rounded-card border border-outline bg-surface-muted/70 p-3.5 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-content-muted">
              Description
            </p>
            <p className="mt-1 text-content">
              {category.description || "No description provided."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Linked Products</p>
              <p className="mt-1 text-base font-bold text-content tabular-nums">
                {category.productCount ?? 0}
              </p>
            </div>
            <div className="rounded-card border border-outline p-3">
              <p className="text-xs text-content-muted">Created On</p>
              <p className="mt-1 text-sm font-semibold text-content">
                {formatDate(category.createdAt)}
              </p>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};
