import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { Button } from "../common/Button";
import { NoticeBanner } from "../common/NoticeBanner";

const getInitialForm = (initialCategory) =>
  initialCategory
    ? {
        name: initialCategory.name || "",
        description: initialCategory.description || "",
        imageUrl: initialCategory.imageUrl || "",
        isActive: initialCategory.isActive ?? true
      }
    : {
        name: "",
        description: "",
        imageUrl: "",
        isActive: true
      };

const CategoryFormBody = ({
  onClose,
  onSubmit,
  initialCategory,
  submitting
}) => {
  const isEditing = Boolean(initialCategory);
  const [form, setForm] = useState(() => getInitialForm(initialCategory));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) {
      next.name = "Category name must be at least 2 characters";
    }
    if (form.description.trim().length > 300) {
      next.description = "Description must not exceed 300 characters";
    }
    if (form.imageUrl.trim() && !/^https?:\/\/.+/i.test(form.imageUrl.trim())) {
      next.imageUrl = "Image URL must start with http:// or https://";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !validate()) return;

    setServerError("");
    try {
      await onSubmit({
        name: form.name.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim(),
        isActive: form.isActive
      });
    } catch (err) {
      setServerError(err.message || "Failed to save category");
    }
  };

  return (
    <>
      {serverError && (
        <NoticeBanner
          tone="error"
          message={serverError}
          className="mb-4"
        />
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id="categoryName"
          label="Category Name *"
          placeholder="e.g., Dairy & Eggs"
          value={form.name}
          onChange={(e) => {
            setForm((p) => ({ ...p, name: e.target.value }));
            if (errors.name) setErrors((p) => ({ ...p, name: "" }));
          }}
          error={errors.name}
        />

        <div className="space-y-1.5">
          <label
            htmlFor="categoryDescription"
            className="block text-xs font-medium text-neutral-700"
          >
            Description
          </label>
          <textarea
            id="categoryDescription"
            rows={3}
            placeholder="Brief description of products in this category"
            value={form.description}
            onChange={(e) => {
              setForm((p) => ({ ...p, description: e.target.value }));
              if (errors.description) setErrors((p) => ({ ...p, description: "" }));
            }}
            className={`sm-input min-h-22 py-2 ${
              errors.description ? "border-danger-400 focus:border-danger-600 focus:ring-danger-600/10" : ""
            }`}
          />
          {errors.description && (
            <p className="text-xs font-medium text-danger-700">{errors.description}</p>
          )}
        </div>

        <Input
          id="categoryImageUrl"
          label="Category Image URL (Optional)"
          placeholder="https://example.com/category.jpg"
          value={form.imageUrl}
          onChange={(e) => {
            setForm((p) => ({ ...p, imageUrl: e.target.value }));
            if (errors.imageUrl) setErrors((p) => ({ ...p, imageUrl: "" }));
          }}
          error={errors.imageUrl}
        />

        <label className="flex cursor-pointer items-center gap-2.5 rounded-control border border-outline bg-surface-muted/70 px-3.5 py-2.5 text-sm text-content">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
            className="h-4 w-4 rounded border-outline accent-primary-600"
          />
          <span>Active category (available when adding products)</span>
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
                : "Create Category"}
          </Button>
        </div>
      </form>
    </>
  );
};

export const CategoryFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  initialCategory = null,
  submitting = false
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title={initialCategory ? "Edit Category" : "Add Category"}
      maxWidth="max-w-lg"
    >
      {isOpen && (
        <CategoryFormBody
          key={initialCategory?._id || "new-category"}
          onClose={onClose}
          onSubmit={onSubmit}
          initialCategory={initialCategory}
          submitting={submitting}
        />
      )}
    </Modal>
  );
};
