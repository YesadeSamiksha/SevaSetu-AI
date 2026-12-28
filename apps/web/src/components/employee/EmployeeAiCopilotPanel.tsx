"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { CheckCircle2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { EmployeeTicket } from "@/types/dashboard";

interface EmployeeAiCopilotPanelProps {
  ticket: EmployeeTicket;
  onApplyResolution: (ticketId: string, editedReply: string) => void;
}

export function EmployeeAiCopilotPanel({
  ticket,
  onApplyResolution,
}: EmployeeAiCopilotPanelProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(ticket.draftReply);

  const isResolved = ticket.status === "Resolved";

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
            <Sparkles
              className="h-5 w-5 text-accent-text"
              aria-hidden="true"
            />
            <h3 className="font-title text-title-md text-dark-text">
              AI Complaint Summary
            </h3>
          </div>
          <span className="font-mono text-mono-sm text-primary tabular-nums">
            {ticket.id}
          </span>
        </header>

        <div className="grid grid-cols-2 gap-3 bg-background border border-border rounded p-3">
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Customer
            </span>
            <p className="font-label text-label-md text-dark-text">
              {ticket.customerName}
            </p>
          </div>
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Detected Language
            </span>
            <p className="font-label text-label-md text-dark-text">
              {ticket.detectedLanguage}
            </p>
          </div>
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Order Reference
            </span>
            <p className="font-mono text-mono-sm text-dark-text tabular-nums">
              {ticket.orderRef}
            </p>
          </div>
          <div>
            <span className="font-label text-label-sm text-secondary-text">
              Category
            </span>
            <p className="font-label text-label-md text-dark-text">
              {ticket.category}
            </p>
          </div>
        </div>

        <p className="font-body text-body-md text-dark-text text-pretty">
          {ticket.aiSummary}
        </p>
      </article>

      {/* Suggested Resolution Panel */}
      <article className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-title text-title-md text-dark-text">
              Suggested Resolution
            </h3>
            <p className="font-body text-body-sm text-secondary-text">
              {ticket.suggestedPolicy}
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container font-label text-label-sm tabular-nums">
            {ticket.matchScore}
          </span>
        </header>

        <div className="bg-background border border-border rounded p-3.5 flex flex-col gap-2">
          <span className="font-label text-label-sm text-secondary-text">
            {ticket.draftLabel}
          </span>
          {isEditing ? (
            <textarea
              rows={4}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              aria-label="Edit suggested resolution draft"
              className="w-full rounded border border-border bg-surface p-2.5 font-body text-body-sm text-dark-text focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          ) : (
            <p className="font-body text-body-sm text-dark-text">{draftText}</p>
          )}
        </div>

        {isResolved ? (
          <div className="p-3 rounded bg-success-container text-on-success-container flex items-center gap-2 font-body text-body-sm">
            <CheckCircle2
              className="h-4 w-4 text-accent-text shrink-0"
              aria-hidden="true"
            />
            <span>
              Resolution applied in UI preview for {ticket.id}.
            </span>
          </div>
        ) : (
          <footer className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsEditing((prev) => !prev)}
            >
              {isEditing ? "Save Draft" : "Edit Draft"}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => {
                setIsEditing(false);
                onApplyResolution(ticket.id, draftText);
              }}
            >
              Apply AI Resolution
            </Button>
          </footer>
        )}
      </article>
    </motion.aside>
  );
}
