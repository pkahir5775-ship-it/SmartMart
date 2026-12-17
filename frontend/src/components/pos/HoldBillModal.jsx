import { useState } from "react";
import { LoaderCircle, PauseCircle } from "lucide-react";
import { formatCurrency } from "../../utils/formatCurrency";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

export const HoldBillModal = ({
  isOpen,
  onClose,
  onConfirm,
  itemCount,
  estimatedTotal,
  loading = false,
  error = ""
}) => {
  const [note, setNote] = useState("");

  const handleClose = () => {
    if (loading) return;
    setNote("");
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const ok = await onConfirm(note.trim());
    if (ok) {
      setNote("");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Hold current bill"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-card border border-outline bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
          <div className="flex items-center justify-between">
            <span>Items in cart</span>
            <span className="font-semibold text-content">{itemCount}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>Estimated total</span>
            <span className="font-semibold text-content">
              {formatCurrency(estimatedTotal)}
            </span>
          </div>
        </div>

        <label className="block text-sm font-medium text-content">
          Reference note <span className="font-normal text-content-muted">(optional)</span>
          <input
            type="text"
            maxLength={120}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Counter 2 customer fetching another item"
            disabled={loading}
            className="mt-1.5 h-11 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
          />
        </label>

        {error && (
          <p className="rounded-control border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700" role="alert">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <PauseCircle className="h-4 w-4" />
            )}
            {loading ? "Saving…" : "Save held bill"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
