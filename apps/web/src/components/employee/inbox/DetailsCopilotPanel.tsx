"use client";

import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Info,
  Mail,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Sparkles,
  Tag,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  BackendTicket,
  EmployeeAiContextResponse,
} from "@/lib/api/employee";
import { getInitials } from "@/lib/api/auth";
import {
  PINNED_TAGS,
  formatSlaRemaining,
  langCodeBadge,
  priorityBadgeClass,
} from "@/components/employee/inbox/inbox-utils";
import { WordRevealText } from "@/components/employee/inbox/WordRevealText";

interface DetailsCopilotPanelProps {
  ticket: BackendTicket | null;
  currentUserId: string;
  nowMs: number;
  activeTab: "details" | "copilot";
  onTabChange: (tab: "details" | "copilot") => void;
  aiContext: EmployeeAiContextResponse | null;
  isLoadingAi: boolean;
  aiError: string | null;
  isUpdatingTags: boolean;
  onRefreshAi: () => void;
  onToggleTag: (tag: string) => void;
  onAddCustomTag: (tag: string) => void;
  onUseSuggestedReply: (text: string) => void;
}

export function DetailsCopilotPanel({
  ticket,
  currentUserId,
  nowMs,
  activeTab,
  onTabChange,
  aiContext,
  isLoadingAi,
  aiError,
  isUpdatingTags,
  onRefreshAi,
  onToggleTag,
  onAddCustomTag,
  onUseSuggestedReply,
}: DetailsCopilotPanelProps) {
  const [customTag, setCustomTag] = useState("");

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error(`Could not copy ${label.toLowerCase()}`);
    }
  };

  const handleCustomTagSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = customTag.trim().toLowerCase().replace(/\s+/g, "-");
    if (!cleaned) return;
    onAddCustomTag(cleaned);
    setCustomTag("");
  };

  const summary =
    aiContext?.copilot_suggestion?.summary ||
    aiContext?.summary ||
    aiContext?.existing_ai_summary ||
    ticket?.ai_summary ||
    null;
  const suggestedReply =
    aiContext?.copilot_suggestion?.suggested_response ||
    aiContext?.suggested_response ||
    ticket?.suggested_reply ||
    null;
  const nextActions =
    aiContext?.copilot_suggestion?.suggested_next_actions ??
    aiContext?.suggested_next_actions ??
    [];

  const ticketTags = ticket?.tags ?? [];
  const customAppliedTags = ticketTags.filter(
    (t) => !(PINNED_TAGS as readonly string[]).includes(t)
  );
  const sla = ticket
    ? formatSlaRemaining(ticket.sla_deadline, ticket.status, nowMs)
    : null;

  return (
    <div className="w-[320px] shrink-0 h-full bg-surface border-l border-border flex flex-col overflow-hidden">
      {/* Tab Header */}
      <div className="h-11 px-2 border-b border-border flex items-center gap-1 shrink-0">
        {(
          [
            { id: "details", label: "Details", icon: Info },
            { id: "copilot", label: "AI Copilot", icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`relative flex-1 h-full inline-flex items-center justify-center gap-1.5 font-label text-label-md transition-colors cursor-pointer ${
                active
                  ? "text-primary"
                  : "text-secondary-text hover:text-dark-text"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
              {active && (
                <motion.span
                  layoutId="details-tab-underline"
                  className="absolute bottom-0 left-3 right-3 h-0.5 bg-primary rounded-full"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      {!ticket ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
          <Info className="h-7 w-7 text-border-strong" aria-hidden="true" />
          <p className="font-title text-title-md text-dark-text">
            No conversation selected
          </p>
          <p className="font-body text-body-sm text-secondary-text">
            Select a ticket from the list to view contact info, tags, SLA, and
            AI Copilot suggestions.
          </p>
        </div>
      ) : activeTab === "details" ? (
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {/* Contact Card */}
          <section className="flex flex-col gap-3">
            <h3 className="font-label text-[11px] uppercase tracking-wider text-secondary-text">
              Contact Info
            </h3>
            <div className="p-3 rounded-md border border-border bg-background/60 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-primary-container text-primary font-label text-label-md flex items-center justify-center shrink-0">
                  {getInitials(ticket.customer_name || "Customer")}
                </span>
                <div className="min-w-0">
                  <p className="font-label text-label-lg text-dark-text truncate">
                    {ticket.customer_name || "Customer"}
                  </p>
                  <p className="font-mono text-[11px] text-secondary-text truncate">
                    {ticket.ticket_code}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 pt-2 border-t border-border/80 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-secondary-text min-w-0">
                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate text-dark-text">
                      {ticket.customer_email || "No email provided"}
                    </span>
                  </span>
                  {ticket.customer_email && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(ticket.customer_email!, "Email")
                      }
                      aria-label="Copy email"
                      className="p-1 rounded text-secondary-text hover:text-primary cursor-pointer shrink-0"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-secondary-text min-w-0">
                    <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate text-dark-text">
                      {ticket.customer_phone || "No phone provided"}
                    </span>
                  </span>
                  {ticket.customer_phone && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(ticket.customer_phone!, "Phone")
                      }
                      aria-label="Copy phone"
                      className="p-1 rounded text-secondary-text hover:text-primary cursor-pointer shrink-0"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Pinned Tag Picker */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-label text-[11px] uppercase tracking-wider text-secondary-text inline-flex items-center gap-1">
                <Tag className="h-3 w-3" aria-hidden="true" />
                Tags
              </h3>
              {isUpdatingTags && (
                <span className="font-body text-[11px] text-secondary-text">
                  Saving…
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PINNED_TAGS.map((tag) => {
                const active = ticketTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    disabled={isUpdatingTags}
                    onClick={() => onToggleTag(tag)}
                    className={`px-2 py-0.5 rounded-full border font-label text-[11px] transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? "bg-primary text-on-primary border-primary"
                        : "bg-background text-secondary-text border-border hover:border-primary/50 hover:text-dark-text"
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}

              {customAppliedTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  disabled={isUpdatingTags}
                  onClick={() => onToggleTag(tag)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-container text-accent-text border border-accent/25 font-label text-[11px] cursor-pointer"
                  title="Click to remove tag"
                >
                  #{tag}
                  <X className="h-2.5 w-2.5" aria-hidden="true" />
                </button>
              ))}
            </div>

            <form
              onSubmit={handleCustomTagSubmit}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                placeholder="Add custom tag…"
                disabled={isUpdatingTags}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded border border-border bg-background text-[12px] text-dark-text placeholder:text-secondary-text focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={!customTag.trim() || isUpdatingTags}
                aria-label="Add tag"
                className="h-8 w-8 rounded border border-border bg-surface hover:border-primary hover:text-primary flex items-center justify-center text-secondary-text disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </section>

          {/* Routing & SLA */}
          <section className="flex flex-col gap-2.5">
            <h3 className="font-label text-[11px] uppercase tracking-wider text-secondary-text">
              Routing &amp; SLA
            </h3>
            <div className="rounded-md border border-border divide-y divide-border text-[12px]">
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-secondary-text inline-flex items-center gap-1.5">
                  <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                  Assignee
                </span>
                <span className="font-label text-dark-text truncate">
                  {ticket.assigned_employee_id === currentUserId
                    ? "You"
                    : ticket.assigned_employee_name ||
                      (ticket.assigned_employee_id ? "Teammate" : "Unassigned")}
                </span>
              </div>

              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-secondary-text">Priority</span>
                <span
                  className={`px-2 py-0.5 rounded-full border font-label text-[10px] uppercase ${priorityBadgeClass(
                    ticket.priority
                  )}`}
                >
                  {ticket.priority}
                </span>
              </div>

              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-secondary-text inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  SLA Countdown
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    sla?.tone === "breach"
                      ? "text-error"
                      : sla?.tone === "warn"
                      ? "text-warning"
                      : sla?.tone === "done"
                      ? "text-accent-text"
                      : "text-dark-text"
                  }`}
                >
                  {sla?.label ?? "—"}
                </span>
              </div>

              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-secondary-text inline-flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                  Order Ref
                </span>
                <span className="font-mono text-[11px] text-dark-text">
                  {ticket.order_ref || "—"}
                </span>
              </div>

              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-secondary-text inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  Language
                </span>
                <span className="px-1.5 py-0.5 rounded bg-primary-container text-primary font-mono text-[10px]">
                  {langCodeBadge(ticket.detected_language)}
                </span>
              </div>

              {ticket.handled_by && (
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-secondary-text">Handled By</span>
                  <span className="font-label text-accent-text capitalize">
                    {ticket.handled_by}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Description */}
          <section className="flex flex-col gap-1.5">
            <h3 className="font-label text-[11px] uppercase tracking-wider text-secondary-text">
              Description
            </h3>
            <p className="p-3 rounded-md border border-border bg-background/50 font-body text-[12px] text-dark-text leading-relaxed whitespace-pre-wrap break-words">
              {ticket.description || "No description provided."}
            </p>
          </section>
        </div>
      ) : (
        /* AI Copilot Tab */
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-label text-label-md text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Live AI Copilot
            </span>
            <button
              type="button"
              onClick={onRefreshAi}
              disabled={isLoadingAi}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border bg-background hover:border-primary font-label text-[11px] text-dark-text cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${isLoadingAi ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>

          {aiError && (
            <div
              role="alert"
              className="p-2.5 rounded border border-error/25 bg-error-container text-on-error-container text-[12px] flex flex-col gap-1.5"
            >
              <span>{aiError}</span>
              <button
                type="button"
                onClick={onRefreshAi}
                className="self-start px-2 py-0.5 rounded bg-surface border border-border text-dark-text font-label text-[11px] cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Fixed-height skeleton blocks for zero layout shift */}
          {isLoadingAi && !summary && !suggestedReply ? (
            <div className="flex flex-col gap-4" aria-label="Loading AI insights">
              <div className="rounded-md border border-border p-3 flex flex-col gap-2">
                <div className="h-3 w-20 rounded skeleton-shimmer" />
                <div className="h-20 w-full rounded skeleton-shimmer" />
              </div>
              <div className="rounded-md border border-border p-3 flex flex-col gap-2">
                <div className="h-3 w-28 rounded skeleton-shimmer" />
                <div className="h-24 w-full rounded skeleton-shimmer" />
              </div>
              <div className="rounded-md border border-border p-3 flex flex-col gap-2">
                <div className="h-3 w-24 rounded skeleton-shimmer" />
                <div className="h-14 w-full rounded skeleton-shimmer" />
              </div>
            </div>
          ) : (
            <>
              <div className="shrink-0 rounded-md border border-primary/20 bg-primary-container/30 p-3 flex flex-col gap-1.5 min-h-[88px]">
                <span className="font-label text-[10px] uppercase tracking-wider text-primary">
                  Context Summary
                </span>
                {summary ? (
                  <WordRevealText
                    text={summary}
                    revealKey={`summary-${ticket.id}-${summary.length}`}
                    className="font-body text-[12.5px] text-dark-text leading-relaxed"
                    stagger={0.012}
                  />
                ) : (
                  <p className="font-body text-[12px] text-secondary-text">
                    No AI summary generated yet. Click Refresh to analyze this
                    thread.
                  </p>
                )}
              </div>

              <div className="shrink-0 rounded-md border border-accent/25 bg-accent-container/45 p-3 flex flex-col gap-2.5 min-h-[116px]">
                <span className="font-label text-[10px] uppercase tracking-wider text-accent-text">
                  Suggested Reply
                </span>
                {suggestedReply ? (
                  <>
                    <WordRevealText
                      text={suggestedReply}
                      revealKey={`reply-${ticket.id}-${suggestedReply.length}`}
                      className="font-body text-[12.5px] text-dark-text leading-relaxed whitespace-pre-wrap"
                      stagger={0.01}
                    />
                    <button
                      type="button"
                      onClick={() => onUseSuggestedReply(suggestedReply)}
                      className="self-start inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-accent text-on-primary font-label text-[11px] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Use Suggested Reply
                    </button>
                  </>
                ) : (
                  <p className="font-body text-[12px] text-secondary-text">
                    No draft reply ready yet. Click Refresh to generate a
                    response.
                  </p>
                )}
              </div>

              <div className="shrink-0 rounded-md border border-border bg-background/50 p-3 flex flex-col gap-2 min-h-[76px]">
                <span className="font-label text-[10px] uppercase tracking-wider text-secondary-text">
                  Recommended Next Actions
                </span>
                {nextActions.length > 0 ? (
                  <ul className="flex flex-col gap-1.5">
                    {nextActions.map((action, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 font-body text-[12px] text-dark-text"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{action}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="font-body text-[12px] text-secondary-text">
                    No specific next actions suggested yet.
                  </p>
                )}
              </div>

              {ticket.suggested_policy && (
                <div className="shrink-0 rounded-md border border-border bg-surface p-3 flex flex-col gap-1">
                  <span className="font-label text-[10px] uppercase tracking-wider text-secondary-text">
                    Suggested Policy
                  </span>
                  <p className="font-body text-[12px] text-dark-text">
                    {ticket.suggested_policy}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
