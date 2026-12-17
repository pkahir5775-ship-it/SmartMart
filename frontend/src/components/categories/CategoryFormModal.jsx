import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { Button } from "../common/Button";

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
        <div
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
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
            className="block text-sm font-medium text-slate-700"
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
            className={`w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
              errors.description ? "border-rose-400" : "border-slate-300"
            }`}
          />
          {errors.description && (
            <p className="text-xs font-medium text-rose-600">{errors.description}</p>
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

        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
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
