"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api/client";
import {
  createCustomerTicket,
  type CustomerTicket,
} from "@/lib/api/customer";
import { clearAuthToken } from "@/lib/auth-storage";
import type { LanguageCode } from "@/types/dashboard";

interface RaiseComplaintModalProps {
  open: boolean;
  language: LanguageCode;
  onClose: () => void;
  onCreated: (ticket: CustomerTicket) => void;
}

const COMPLAINT_CATEGORIES = [
  { value: "general", label: "General Support" },
  { value: "delivery", label: "Delivery & Shipping" },
  { value: "billing", label: "Billing & Invoice" },
  { value: "refund", label: "Refund & Return" },
  { value: "technical", label: "Technical Issue" },
  { value: "account", label: "Account & Profile" },
] as const;

export function RaiseComplaintModal({
  open,
  language,
  onClose,
  onCreated,
}: RaiseComplaintModalProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [orderRef, setOrderRef] = useState("");
  const [category, setCategory] = useState<string>("general");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const trimmedOrderRef = orderRef.trim();

    if (trimmedTitle.length < 3 || trimmedTitle.length > 200) {
      setErrorMessage("Complaint title must be between 3 and 200 characters.");
      return;
    }
    if (trimmedDescription.length < 5 || trimmedDescription.length > 5000) {
      setErrorMessage("Description must be between 5 and 5000 characters.");
      return;
    }
    if (trimmedOrderRef.length > 64) {
      setErrorMessage("Order reference must be 64 characters or fewer.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const created = await createCustomerTicket({
        title: trimmedTitle,
        description: trimmedDescription,
        order_ref: trimmedOrderRef || null,
        category,
        detected_language: language,
      });
      setTitle("");
      setDescription("");
      setOrderRef("");
      setCategory("general");
      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        onClose();
        router.replace("/login");
        return;
      }
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Unable to submit your complaint. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Report an Issue"
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/40 p-2 sm:p-4"
    >
      <div className="w-full max-w-lg bg-surface border border-border rounded-md shadow-lg flex flex-col max-h-[90vh] overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-2 bg-background">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded bg-accent-container text-accent-text flex items-center justify-center shrink-0">
              <AlertTriangle className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-title text-title-md text-dark-text truncate">
                Report an Issue
              </h3>
              <p className="font-body text-body-sm text-secondary-text truncate">
                Submit a support ticket directly to our team
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close complaint form"
            className="p-1.5 rounded text-secondary-text hover:text-dark-text hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto"
        >
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded bg-error-container text-on-error-container border border-border flex items-start gap-2"
            >
              <AlertCircle
                className="h-4 w-4 text-error shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="font-body text-body-sm">{errorMessage}</p>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="complaint-title"
              className="font-label text-label-md text-dark-text"
            >
              Complaint Title <span className="text-error">*</span>
            </label>
            <input
              id="complaint-title"
              type="text"
              required
              minLength={3}
              maxLength={200}
              disabled={isSubmitting}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Duplicate charge on monthly invoice"
              className="px-3.5 py-2 rounded bg-background border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="complaint-category"
                className="font-label text-label-md text-dark-text"
              >
                Category
              </label>
              <select
                id="complaint-category"
                disabled={isSubmitting}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="px-3.5 py-2 rounded bg-background border border-border text-dark-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60"
              >
                {COMPLAINT_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="complaint-order-ref"
                className="font-label text-label-md text-dark-text"
              >
                Order Reference (optional)
              </label>
              <input
                id="complaint-order-ref"
                type="text"
                maxLength={64}
                disabled={isSubmitting}
                value={orderRef}
                onChange={(e) => setOrderRef(e.target.value)}
                placeholder="e.g., ORD-9102"
                className="px-3.5 py-2 rounded bg-background border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="complaint-description"
              className="font-label text-label-md text-dark-text"
            >
              Description <span className="text-error">*</span>
            </label>
            <textarea
              id="complaint-description"
              rows={4}
              required
              minLength={5}
              maxLength={5000}
              disabled={isSubmitting}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened and how we can help…"
              className="px-3.5 py-2 rounded bg-background border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60 resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Submitting…" : "Submit Complaint"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
