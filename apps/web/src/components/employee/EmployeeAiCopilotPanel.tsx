"use client";

import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { CheckCircle2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { BackendTicketStatus, CustomerTicket } from "@/lib/api/customer";
import type { EmployeeAiContextResponse } from "@/lib/api/employee";

interface EmployeeAiCopilotPanelProps {
  ticket: CustomerTicket | null;
  context: EmployeeAiContextResponse | null;
  isLoadingContext: boolean;
  isGeneratingAi: boolean;
  isUpdatingStatus: boolean;
  isAddingNote: boolean;
  isSendingReply: boolean;
  actionError: string | null;
  onGenerateAiSuggestion: (ticketId: string) => void;
  onUpdateStatus: (ticketId: string, nextStatus: BackendTicketStatus) => void;
  onAddInternalNote: (ticketId: string, noteText: string) => Promise<boolean>;
  onSendReply: (ticketId: string, replyText: string) => Promise<boolean>;
}

const ALLOWED_TRANSITIONS: Record<
  BackendTicketStatus,
  Array<{ status: BackendTicketStatus; label: string }>
> = {
  open: [
    { status: "assigned", label: "Accept Assignment" },
    { status: "in_progress", label: "Start Work" },
  ],
  assigned: [
    { status: "in_progress", label: "Start Work" },
    { status: "pending", label: "Mark Pending" },
    { status: "resolved", label: "Resolve Ticket" },
  ],
  in_progress: [
    { status: "pending", label: "Mark Pending" },
    { status: "resolved", label: "Resolve Ticket" },
  ],
  pending: [
    { status: "in_progress", label: "Resume Work" },
    { status: "resolved", label: "Resolve Ticket" },
  ],
  resolved: [
    { status: "in_progress", label: "Reopen" },
    { status: "closed", label: "Close Ticket" },
  ],
  closed: [],
};

export function EmployeeAiCopilotPanel({
  ticket,
  context,
  isLoadingContext,
  isGeneratingAi,
  isUpdatingStatus,
  isAddingNote,
  isSendingReply,
  actionError,
  onGenerateAiSuggestion,
  onUpdateStatus,
  onAddInternalNote,
  onSendReply,
}: EmployeeAiCopilotPanelProps) {
  const [noteInput, setNoteInput] = useState("");
  const [replyInput, setReplyInput] = useState("");

  if (!ticket) {
    return (
      <aside id="ai-panel" className="xl:col-span-5">
        <div className="bg-surface border border-border rounded-md p-6 text-center">
          <p className="font-title text-title-md text-dark-text">
            No ticket selected
          </p>
          <p className="font-body text-body-sm text-secondary-text mt-1">
            Select an assigned ticket from the queue to inspect its conversation,
            internal notes, and AI copilot suggestions.
          </p>
        </div>
      </aside>
    );
  }

  const transitions = ALLOWED_TRANSITIONS[ticket.status] ?? [];
  const suggestion = context?.copilot_suggestion ?? null;
  const messages = context?.conversation_history ?? [];
  const notes = context?.internal_notes ?? [];

  const handleNoteSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed || isAddingNote) return;
    const ok = await onAddInternalNote(ticket.id, trimmed);
    if (ok) setNoteInput("");
  };

  const handleReplySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = replyInput.trim();
    if (!trimmed || isSendingReply) return;
    const ok = await onSendReply(ticket.id, trimmed);
    if (ok) setReplyInput("");
  };

  return (
    <motion.aside
      id="ai-panel"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className="xl:col-span-5 flex flex-col gap-4"
    >
      {/* AI-Generated Complaint Summary Panel */}
      <article className="bg-surface border border-border rounded-md p-5 flex flex-col gap-3">
        <header className="flex items-center justify-between gap-2 pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-accent-text" aria-hidden="true" />
            <h3 className="font-title text-title-md text-dark-text">
              Ticket Details &amp; Copilot
            </h3>
          </div>
          <span className="font-mono text-mono-sm text-primary tabular-nums">
            {ticket.ticket_code}
          </span>
        </header>

        <div className="grid grid-cols-2 gap-3 bg-background border border-border rounded p-3">
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Category
            </span>
            <p className="font-label text-label-md text-dark-text capitalize">
              {ticket.category}
            </p>
          </div>
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Language
            </span>
            <p className="font-label text-label-md text-dark-text uppercase">
              {ticket.detected_language}
            </p>
          </div>
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Order Ref
            </span>
            <p className="font-mono text-mono-sm text-dark-text tabular-nums">
              {ticket.order_ref || "—"}
            </p>
          </div>
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Status
            </span>
            <p className="font-label text-label-md text-dark-text capitalize">
              {ticket.status.replace(/_/g, " ")}
            </p>
          </div>
        </div>

        <p className="font-body text-body-sm text-dark-text whitespace-pre-wrap">
          {ticket.description}
        </p>

        {/* Status Transition Actions */}
        {transitions.length > 0 ? (
          <div className="pt-2 border-t border-border flex flex-wrap gap-2">
            {transitions.map((t) => (
              <Button
                key={t.status}
                type="button"
                variant={t.status === "resolved" ? "primary" : "secondary"}
                size="sm"
                disabled={isUpdatingStatus}
                onClick={() => onUpdateStatus(ticket.id, t.status)}
              >
                {t.label}
              </Button>
            ))}
          </div>
        ) : (
          <div className="p-2.5 rounded bg-success-container text-on-success-container flex items-center gap-2 font-body text-body-sm">
            <CheckCircle2 className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
            <span>Ticket is closed.</span>
          </div>
        )}
      </article>
    </motion.aside>
  );
}
