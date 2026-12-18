import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "../common/Modal";
import { Input } from "../common/Input";
import { Button } from "../common/Button";
import { NoticeBanner } from "../common/NoticeBanner";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{7,18}$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const getInitialForm = (supplier) =>
  supplier
    ? {
        name: supplier.name || "",
        companyName: supplier.companyName || "",
        contactPerson: supplier.contactPerson || "",
        email: supplier.email || "",
        phone: supplier.phone || "",
        alternatePhone: supplier.alternatePhone || "",
        address: supplier.address || "",
        city: supplier.city || "",
        state: supplier.state || "",
        postalCode: supplier.postalCode || "",
        gstin: supplier.gstin || "",
        notes: supplier.notes || "",
        isActive: supplier.isActive ?? true
      }
    : {
        name: "",
        companyName: "",
        contactPerson: "",
        email: "",
        phone: "",
        alternatePhone: "",
        address: "",
        city: "",
        state: "",
        postalCode: "",
        gstin: "",
        notes: "",
        isActive: true
      };

const SupplierFormBody = ({ onClose, onSubmit, initialSupplier, submitting }) => {
  const isEditing = Boolean(initialSupplier);
  const [form, setForm] = useState(() => getInitialForm(initialSupplier));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");

  const setField = (field) => (event) => {
    const value =
      event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: "" }));
    if (serverError) setServerError("");
  };

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) next.name = "Supplier name is required (min 2 chars)";
    if (form.contactPerson.trim().length < 2)
      next.contactPerson = "Contact person is required";
    if (!EMAIL_REGEX.test(form.email.trim())) next.email = "Enter a valid email address";
    if (!PHONE_REGEX.test(form.phone.trim())) next.phone = "Enter a valid phone number";
    if (form.alternatePhone.trim() && !PHONE_REGEX.test(form.alternatePhone.trim())) {
      next.alternatePhone = "Invalid alternate phone number";
    }
    if (form.gstin.trim() && !GSTIN_REGEX.test(form.gstin.trim().toUpperCase())) {
      next.gstin = "Invalid 15-character GSTIN";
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
        companyName: form.companyName.trim(),
        contactPerson: form.contactPerson.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        alternatePhone: form.alternatePhone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postalCode: form.postalCode.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        notes: form.notes.trim(),
        isActive: form.isActive
      });
    } catch (err) {
      setServerError(err.message || "Failed to save supplier");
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="supName"
            label="Supplier Name *"
            placeholder="e.g., FreshDairy Distributors"
            value={form.name}
            onChange={setField("name")}
            error={errors.name}
          />
          <Input
            id="supCompany"
            label="Company Name"
            placeholder="e.g., FreshDairy Pvt Ltd"
            value={form.companyName}
            onChange={setField("companyName")}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="supContact"
            label="Contact Person *"
            placeholder="e.g., Rajesh Kulkarni"
            value={form.contactPerson}
            onChange={setField("contactPerson")}
            error={errors.contactPerson}
          />
          <Input
            id="supEmail"
            type="email"
            label="Email *"
            placeholder="orders@supplier.com"
            value={form.email}
            onChange={setField("email")}
            error={errors.email}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            id="supPhone"
            label="Phone *"
            placeholder="+91 9876543210"
            value={form.phone}
            onChange={setField("phone")}
            error={errors.phone}
          />
          <Input
            id="supAltPhone"
            label="Alternate Phone"
            placeholder="Optional"
            value={form.alternatePhone}
            onChange={setField("alternatePhone")}
            error={errors.alternatePhone}
          />
          <Input
            id="supGstin"
            label="GSTIN"
            placeholder="27ABCDE1234F1Z5"
            value={form.gstin}
            onChange={setField("gstin")}
            error={errors.gstin}
          />
        </div>

        <Input
          id="supAddress"
          label="Address"
          placeholder="Street, industrial estate, area"
          value={form.address}
          onChange={setField("address")}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            id="supCity"
            label="City"
            placeholder="Mumbai"
            value={form.city}
            onChange={setField("city")}
          />
          <Input
            id="supState"
            label="State"
            placeholder="Maharashtra"
            value={form.state}
            onChange={setField("state")}
          />
          <Input
            id="supPostal"
            label="Postal Code"
            placeholder="400001"
            value={form.postalCode}
            onChange={setField("postalCode")}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="supNotes" className="block text-xs font-medium text-neutral-700">
            Notes
          </label>
          <textarea
            id="supNotes"
            rows={2}
            placeholder="Delivery schedule, credit terms, or bank remarks..."
            value={form.notes}
            onChange={setField("notes")}
            className="sm-input min-h-18 py-2"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-control border border-outline bg-surface-muted/70 px-3.5 py-2.5 text-sm text-content">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={setField("isActive")}
            className="h-4 w-4 rounded border-outline accent-primary-600"
          />
          <span>Active supplier (can receive new purchase orders)</span>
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
                : "Create Supplier"}
          </Button>
        </div>
      </form>
    </>
  );
};

export const SupplierFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  initialSupplier = null,
  submitting = false
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title={initialSupplier ? "Edit Supplier" : "Add Supplier"}
      maxWidth="max-w-2xl"
    >
      {isOpen && (
        <SupplierFormBody
          key={initialSupplier?._id || "new-supplier"}
          onClose={onClose}
          onSubmit={onSubmit}
          initialSupplier={initialSupplier}
          submitting={submitting}
        />
      )}
    </Modal>
  );
};
