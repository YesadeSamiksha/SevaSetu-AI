"use client";

import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRightLeft,
  Globe,
  Inbox,
  Lock,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { getInitials } from "@/lib/api/auth";
import type { BackendTicket, EmployeeTeammate } from "@/lib/api/employee";

interface TransferModalProps {
  open: boolean;
  ticket: BackendTicket | null;
  teammates: EmployeeTeammate[];
  currentUserId: string;
  isLoadingTeammates?: boolean;
  onClose: () => void;
  onConfirm: (
    targetEmployeeId: string | null,
    noteText?: string
  ) => Promise<string | null>;
}

export function TransferModal({
  open,
  ticket,
  teammates,
  currentUserId,
  isLoadingTeammates = false,
  onClose,
  onConfirm,
}: TransferModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addNote, setAddNote] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ticketLang = (ticket?.detected_language || "en").toLowerCase().slice(0, 2);

  const handleClose = () => {
    if (isSubmitting) return;
    setError(null);
    setNoteText("");
    setAddNote(false);
    setSelectedId(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    setError(null);
    setIsSubmitting(true);
    const trimmedNote = addNote ? noteText.trim() : "";
    const errMsg = await onConfirm(selectedId, trimmedNote || undefined);
    setIsSubmitting(false);
    if (errMsg) {
      setError(errMsg);
    } else {
      setNoteText("");
      setAddNote(false);
      setSelectedId(null);
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && ticket && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Transfer ticket"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/35 backdrop-blur-[1px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-surface border border-border rounded-md shadow-xl overflow-hidden flex flex-col max-h-[88dvh]"
          >
            <div className="px-4 py-3.5 border-b border-border bg-background flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-headline text-headline-sm text-dark-text leading-tight">
                    Transfer Ticket
                  </h2>
                  <p className="font-mono text-[11px] text-secondary-text truncate">
                    {ticket.ticket_code} • {ticket.customer_name || "Customer"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting}
                aria-label="Close transfer modal"
                className="p-1.5 rounded text-secondary-text hover:text-dark-text hover:bg-surface-subtle cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="flex flex-col min-h-0 flex-1"
            >
              <div className="p-4 overflow-y-auto flex flex-col gap-3">
                {error && (
                  <div
                    role="alert"
                    className="p-2.5 rounded bg-error-container border border-error/25 text-on-error-container flex items-start gap-2 text-body-sm"
                  >
                    <AlertCircle className="h-4 w-4 text-error shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <p className="font-label text-[11px] uppercase tracking-wider text-secondary-text">
                    Destination
                  </p>

                  {/* Return to Unassigned Queue */}
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className={`w-full text-left px-3 py-2.5 rounded border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      selectedId === null
                        ? "border-warning bg-warning-container/60"
                        : "border-border bg-background/50 hover:border-border-strong"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-warning-container text-warning flex items-center justify-center shrink-0">
                        <Inbox className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-label text-label-lg text-dark-text">
                          Return to Unassigned Queue
                        </p>
                        <p className="font-body text-[12px] text-secondary-text">
                          Any available specialist can claim this ticket
                        </p>
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                        selectedId === null
                          ? "border-warning bg-warning"
                          : "border-border-strong"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <p className="font-label text-[11px] uppercase tracking-wider text-secondary-text">
                    Team Specialists ({teammates.length})
                  </p>

                  {isLoadingTeammates ? (
                    <div className="flex flex-col gap-2">
                      <div className="h-14 rounded skeleton-shimmer" />
                      <div className="h-14 rounded skeleton-shimmer" />
                    </div>
                  ) : teammates.length === 0 ? (
                    <p className="px-3 py-4 rounded border border-dashed border-border text-center font-body text-body-sm text-secondary-text">
                      No other teammates found right now.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                      {teammates.map((mate) => {
                        const isSelected = selectedId === mate.id;
                        const isCurrentOwner =
                          ticket.assigned_employee_id === mate.id;
                        const isSelf = mate.id === currentUserId;
                        const mateLangs = (mate.languages ?? []).map((l) =>
                          l.toLowerCase().slice(0, 2)
                        );
                        const langMatch = mateLangs.includes(ticketLang);
                        const atCapacity =
                          mate.active_ticket_count >= mate.max_capacity;

                        return (
                          <button
                            key={mate.id}
                            type="button"
                            disabled={isCurrentOwner}
                            onClick={() => setSelectedId(mate.id)}
                            className={`w-full text-left px-3 py-2.5 rounded border flex items-center justify-between gap-3 transition-colors ${
                              isCurrentOwner
                                ? "opacity-55 cursor-not-allowed border-border bg-surface-subtle"
                                : isSelected
                                ? "border-primary bg-primary-container/50 cursor-pointer"
                                : "border-border bg-surface hover:border-primary/40 hover:bg-background/60 cursor-pointer"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="relative shrink-0">
                                <span className="w-8 h-8 rounded-full bg-primary-container text-primary font-label text-label-md flex items-center justify-center">
                                  {getInitials(mate.full_name)}
                                </span>
                                <span
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-surface ${
                                    mate.is_available
                                      ? "bg-accent"
                                      : "bg-border-strong"
                                  }`}
                                  title={
                                    mate.is_available ? "Accepting chats" : "Away"
                                  }
                                />
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-label text-label-lg text-dark-text truncate">
                                    {mate.full_name}
                                    {isSelf ? " (You)" : ""}
                                  </span>
                                  {isCurrentOwner && (
                                    <span className="px-1.5 py-0.5 rounded bg-surface border border-border font-label text-[10px] text-secondary-text">
                                      Current
                                    </span>
                                  )}
                                  {langMatch && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-accent-container text-accent-text font-label text-[10px]">
                                      <Globe className="h-2.5 w-2.5" />
                                      {ticketLang.toUpperCase()} match
                                    </span>
                                  )}
                                </div>
                                <p className="font-body text-[12px] text-secondary-text truncate">
                                  <span className="capitalize">
                                    {mate.department || "general"}
                                  </span>{" "}
                                  • {mate.email}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-full font-mono text-[11px] tabular-nums border ${
                                  atCapacity
                                    ? "bg-error-container text-error border-error/25"
                                    : "bg-background text-secondary-text border-border"
                                }`}
                              >
                                {mate.active_ticket_count}/{mate.max_capacity}
                              </span>
                              <span
                                className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                                  isSelected
                                    ? "border-primary bg-primary"
                                    : "border-border-strong"
                                }`}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Optional Handover Note */}
                <div className="pt-1 border-t border-border">
                  <label className="inline-flex items-center gap-2 font-label text-label-lg text-dark-text cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={addNote}
                      onChange={(e) => setAddNote(e.target.checked)}
                      className="rounded border-border-strong text-warning focus:ring-warning"
                    />
                    <Lock className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                    <span>Add internal handover note</span>
                  </label>

                  <AnimatePresence initial={false}>
                    {addNote && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                      >
                        <textarea
                          rows={3}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Context for the next specialist (hidden from customer)…"
                          className="mt-2 w-full px-3 py-2 rounded border border-warning/40 bg-warning-container/55 text-on-warning-container placeholder:text-warning/70 font-body text-body-sm focus:border-warning focus:outline-none focus:ring-2 focus:ring-warning/20 resize-none"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-border bg-background flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={handleClose}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmitting}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? "Transferring…"
                      : selectedId === null
                      ? "Return to Queue"
                      : "Transfer Ticket"}
                  </span>
                </Button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
