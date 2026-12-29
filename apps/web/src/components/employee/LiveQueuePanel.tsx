"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import {
  Bot,
  CheckCircle2,
  Headset,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api/client";
import type { BackendChatMessage } from "@/lib/api/customer-chat";
import {
  createEmployeeInternalNote,
  fetchEmployeeAiContext,
  fetchEmployeeInternalNotes,
  fetchEmployeeTicketMessages,
  fetchEmployeeTickets,
  sendEmployeeTicketReply,
  updateEmployeeTicketStatus,
  type BackendTicket,
  type EmployeeInternalNote,
} from "@/lib/api/employee";

function statusTone(status: BackendTicket["status"]): string {
  switch (status) {
    case "resolved":
    case "closed":
      return "bg-success-container text-on-success-container";
    case "in_progress":
    case "assigned":
      return "bg-info-container text-on-info-container";
    default:
      return "bg-warning-container text-on-warning-container";
  }
}

export function LiveQueuePanel() {
  const [tickets, setTickets] = useState<BackendTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<BackendChatMessage[]>([]);
  const [replyText, setReplyText] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isDrafting, setIsDrafting] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [notes, setNotes] = useState<EmployeeInternalNote[]>([]);
  const [notesBlockedHint, setNotesBlockedHint] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [isAddingNote, setIsAddingNote] = useState(false);

  const loadTickets = useCallback(async (quiet = false) => {
    if (!quiet) setIsRefreshing(true);
    try {
      const list = await fetchEmployeeTickets(true);
      setTickets(list);
      setSelectedId((curr) =>
        curr && list.some((t) => t.id === curr) ? curr : list[0]?.id ?? null
      );
    } catch {
      // Keep UI quiet on background polling errors
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const loadMessages = useCallback(async (ticketId: string) => {
    try {
      const res = await fetchEmployeeTicketMessages(ticketId);
      setMessages(res);
    } catch {
      setMessages([]);
    }
  }, []);

  const loadNotes = useCallback(async (ticketId: string) => {
    try {
      const res = await fetchEmployeeInternalNotes(ticketId);
      setNotes(res);
      setNotesBlockedHint(null);
    } catch (err) {
      setNotes([]);
      if (err instanceof ApiError && err.status === 403) {
        setNotesBlockedHint("Send a reply to claim this ticket before adding internal notes.");
      } else {
        setNotesBlockedHint(null);
      }
    }
  }, []);

  useEffect(() => {
    const boot = setTimeout(() => void loadTickets(), 0);
    const interval = setInterval(() => void loadTickets(true), 6000);
    return () => {
      clearTimeout(boot);
      clearInterval(interval);
    };
  }, [loadTickets]);

  useEffect(() => {
    if (!selectedId) return;
    const boot = setTimeout(() => {
      void loadMessages(selectedId);
      void loadNotes(selectedId);
    }, 0);
    const interval = setInterval(() => void loadMessages(selectedId), 6000);
    return () => {
      clearTimeout(boot);
      clearInterval(interval);
    };
  }, [selectedId, loadMessages, loadNotes]);

  const selectedTicket = tickets.find((t) => t.id === selectedId) ?? null;

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim() || isSending) return;
    setIsSending(true);
    try {
      await sendEmployeeTicketReply(selectedTicket.id, replyText.trim());
      setReplyText("");
      toast.success(`Reply sent to ${selectedTicket.ticket_code} (live in widget)`);
      await loadMessages(selectedTicket.id);
      await loadNotes(selectedTicket.id);
      await loadTickets(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to send reply");
    } finally {
      setIsSending(false);
    }
  };

  const handleAddInternalNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !noteText.trim() || isAddingNote) return;
    setIsAddingNote(true);
    try {
      await createEmployeeInternalNote(selectedTicket.id, noteText.trim());
      setNoteText("");
      toast.success("Internal note saved (employee-only)");
      await loadNotes(selectedTicket.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to add internal note");
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleAiDraft = async () => {
    if (!selectedTicket || isDrafting) return;
    setIsDrafting(true);
    try {
      const ctx = await fetchEmployeeAiContext(selectedTicket.id, true);
      const suggestion =
        (ctx as unknown as { copilot_suggestion?: { suggested_response?: string } })
          ?.copilot_suggestion?.suggested_response || ctx.suggested_response;
      if (suggestion?.trim()) {
        setReplyText(suggestion.trim());
        toast.success("AI draft loaded — review and click Send");
      } else {
        toast.message("No AI draft returned for this ticket yet.");
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "AI draft unavailable");
    } finally {
      setIsDrafting(false);
    }
  };

  const handleResolve = async () => {
    if (!selectedTicket || isResolving) return;
    setIsResolving(true);
    try {
      await updateEmployeeTicketStatus(selectedTicket.id, "resolved");
      toast.success(
        `Ticket ${selectedTicket.ticket_code} resolved — summary queued for customer email`
      );
      await loadTickets(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not resolve ticket");
    } finally {
      setIsResolving(false);
    }
  };

  return (
    <section
      id="live-queue"
      className="bg-surface border border-primary/30 rounded-md overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3 bg-primary-container/25 border-b border-border flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-accent" />
          </span>
          <h2 className="font-title text-title-md text-dark-text">
            Live Shared Queue (Widget &amp; Customer Tickets)
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-surface border border-border font-mono text-[11px] text-primary tabular-nums">
            {tickets.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void loadTickets()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border bg-surface hover:border-primary font-label text-label-sm text-dark-text cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {isLoading ? (
        <div className="p-5 flex flex-col gap-2">
          <div className="h-10 rounded skeleton-shimmer" />
          <div className="h-10 rounded skeleton-shimmer" />
        </div>
      ) : tickets.length === 0 ? (
        <div className="p-6 text-center">
          <p className="font-title text-title-md text-dark-text">
            No live tickets yet
          </p>
          <p className="font-body text-body-sm text-secondary-text mt-1">
            Open <span className="font-mono">/widget</span>, enter Name &amp;
            Email, and send a message — it will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border">
          {/* Ticket list */}
          <div className="lg:col-span-5 max-h-[380px] overflow-y-auto divide-y divide-border">
            {tickets.map((t) => {
              const active = t.id === selectedId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left p-3.5 flex flex-col gap-1 transition-colors cursor-pointer ${
                    active ? "bg-primary-container/25" : "hover:bg-background"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      {t.ticket_code}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-[11px] capitalize ${statusTone(
                        t.status
                      )}`}
                    >
                      {t.status.replace("_", " ")}
                    </span>
                  </div>
                  <p className="font-label text-label-md text-dark-text truncate">
                    {t.title}
                  </p>
                  <p className="font-body text-[12px] text-secondary-text">
                    {t.category} • {t.detected_language.toUpperCase()}
                    {!t.assigned_employee_id ? " • Unassigned" : ""}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Live thread & reply box */}
          <div className="lg:col-span-7 flex flex-col max-h-[540px]">
            {selectedTicket && (
              <>
                <div className="px-4 py-2.5 bg-background border-b border-border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-label text-label-md text-dark-text">
                      {selectedTicket.ticket_code} — {selectedTicket.title}
                    </p>
                    <p className="font-body text-[12px] text-secondary-text">
                      {selectedTicket.order_ref
                        ? `Order: ${selectedTicket.order_ref}`
                        : "No order ref"}
                    </p>
                  </div>
                  {selectedTicket.status !== "resolved" &&
                    selectedTicket.status !== "closed" && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={isResolving}
                        onClick={() => void handleResolve()}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                        <span>{isResolving ? "Resolving…" : "Resolve & Email Summary"}</span>
                      </Button>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-2.5 bg-background/40">
                  {messages.length === 0 ? (
                    <p className="text-center text-body-sm text-secondary-text my-auto">
                      No messages on this ticket yet.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isEmp = m.sender_role === "employee";
                      const isAi = m.sender_role === "ai";
                      return (
                        <motion.div
                          key={m.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`max-w-[88%] rounded-md px-3 py-2 text-body-sm whitespace-pre-wrap break-words ${
                            isEmp
                              ? "self-end bg-accent-container text-on-accent-container border border-accent/25"
                              : isAi
                              ? "self-start bg-surface border border-border text-dark-text"
                              : "self-start bg-primary-container/60 text-dark-text"
                          }`}
                        >
                          <div className="flex items-center gap-1 mb-0.5 font-label text-[11px] opacity-80">
                            {isEmp ? (
                              <>
                                <Headset className="h-3 w-3" aria-hidden="true" />
                                <span>You (Agent)</span>
                              </>
                            ) : isAi ? (
                              <>
                                <Bot className="h-3 w-3 text-primary" aria-hidden="true" />
                                <span>Seva Setu AI</span>
                              </>
                            ) : (
                              <>
                                <User className="h-3 w-3" aria-hidden="true" />
                                <span>Customer</span>
                              </>
                            )}
                          </div>
                          <p>{m.translated_text || m.original_text}</p>
                        </motion.div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={(e) => void handleSendReply(e)}
                  className="p-3 border-t border-border bg-surface flex items-center gap-2"
                >
                  <button
                    type="button"
                    disabled={isDrafting}
                    onClick={() => void handleAiDraft()}
                    title="Generate AI reply draft"
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded border border-border bg-background hover:border-accent text-accent-text font-label text-label-sm shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {isDrafting ? "Drafting…" : "AI Draft"}
                    </span>
                  </button>
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply to customer (shows live in widget)…"
                    className="flex-1 min-w-0 px-3 py-2 rounded border border-border bg-background text-dark-text font-body text-body-sm focus:border-primary focus:outline-none"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!replyText.trim() || isSending}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Send</span>
                  </Button>
                </form>

                {/* Employee-Only Internal Notes */}
                <div className="border-t border-border bg-background/60 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-secondary-text">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Internal Notes (Hidden from Customer)</span>
                    </span>
                    <span className="font-mono text-[11px] text-secondary-text tabular-nums">
                      {notes.length}
                    </span>
                  </div>

                  {notesBlockedHint ? (
                    <p className="font-body text-[12px] text-secondary-text">
                      {notesBlockedHint}
                    </p>
                  ) : (
                    <>
                      {notes.length > 0 && (
                        <div className="max-h-24 overflow-y-auto flex flex-col gap-1.5">
                          {notes.map((n) => (
                            <div
                              key={n.id}
                              className="px-2.5 py-1.5 rounded border border-border bg-surface text-[12px] text-dark-text"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-secondary-text mb-0.5">
                                <span className="font-label">{n.author_name}</span>
                                <span>
                                  {new Date(n.created_at).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap break-words">{n.note_text}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      <form
                        onSubmit={(e) => void handleAddInternalNote(e)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Add internal note (hidden from customer)…"
                          aria-label="Internal note"
                          className="flex-1 min-w-0 px-3 py-1.5 rounded border border-border bg-surface text-dark-text font-body text-body-sm focus:border-primary focus:outline-none"
                        />
                        <Button
                          type="submit"
                          variant="secondary"
                          size="sm"
                          disabled={!noteText.trim() || isAddingNote}
                        >
                          <span>{isAddingNote ? "Saving…" : "Add Note"}</span>
                        </Button>
                      </form>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
