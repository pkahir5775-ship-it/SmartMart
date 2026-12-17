import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "../common/Button";
import { Input } from "../common/Input";
import { Modal } from "../common/Modal";
import { validateCustomerProfile } from "../../utils/customerValidation";

const initialForm = (customer) => ({
  name: customer?.name || "",
  mobile: customer?.mobile || "",
  email: customer?.email || "",
  address: customer?.address || ""
});

const CustomerForm = ({
  customer,
  onClose,
  onSubmit,
  submitting
}) => {
  const [form, setForm] = useState(() => initialForm(customer));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");

  const setField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: "" }));
    setServerError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors = validateCustomerProfile(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      await onSubmit({
        name: form.name.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim().toLowerCase(),
        address: form.address.trim()
      });
    } catch (error) {
      setServerError(error.message || "Unable to save this customer.");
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
          id="customerName"
          label="Customer name *"
          maxLength={120}
          autoComplete="name"
          value={form.name}
          onChange={setField("name")}
          error={errors.name}
          placeholder="e.g. Asha Sharma"
        />
        <Input
          id="customerMobile"
          label="Mobile number *"
          type="tel"
          inputMode="numeric"
          maxLength={10}
          autoComplete="tel"
          value={form.mobile}
          onChange={setField("mobile")}
          error={errors.mobile}
          placeholder="10-digit mobile number"
        />
        <Input
          id="customerEmail"
          label="Email (optional)"
          type="email"
          maxLength={254}
          autoComplete="email"
          value={form.email}
          onChange={setField("email")}
          error={errors.email}
          placeholder="customer@example.com"
        />
        <div className="space-y-1.5">
          <label
            htmlFor="customerAddress"
            className="block text-sm font-medium text-slate-700"
          >
            Address (optional)
          </label>
          <textarea
            id="customerAddress"
            rows={3}
            maxLength={250}
            value={form.address}
            onChange={setField("address")}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            placeholder="Street, area, city"
          />
          {errors.address && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {errors.address}
            </p>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting
              ? "Saving..."
              : customer
                ? "Save Changes"
                : "Create Customer"}
          </Button>
        </div>
      </form>
    </>
  );
};

export const CustomerFormModal = ({
  isOpen,
  onClose,
  onSubmit,
  customer = null,
  submitting = false
}) => (
  <Modal
    isOpen={isOpen}
    onClose={submitting ? () => {} : onClose}
    title={customer ? "Edit Customer" : "Add Customer"}
    maxWidth="max-w-xl"
  >
    {isOpen && (
      <CustomerForm
        key={customer?._id || "new-customer"}
        customer={customer}
        onClose={onClose}
        onSubmit={onSubmit}
        submitting={submitting}
      />
    )}
  </Modal>
);
