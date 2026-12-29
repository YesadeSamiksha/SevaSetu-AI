"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Headset,
  LogOut,
  Mic,
  Package,
  Phone,
  Plus,
  Receipt,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Ticket,
  UserRound,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { ApiError } from "@/lib/api/client";
import {
  fetchWidgetTicketMessages,
  fetchWidgetTickets,
  identifyWidgetVisitor,
  sendWidgetChat,
  transcribeWidgetVoice,
  type WidgetMessage,
  type WidgetTicket,
} from "@/lib/api/widget";
import { CUSTOMER_LANGUAGES } from "@/lib/mock-customer-data";
import type { LanguageCode } from "@/types/dashboard";

const VISITOR_STORAGE_KEY = "sevasetu_widget_visitor";
const POLL_INTERVAL_MS = 5000;

interface StoredVisitor {
  name: string;
  email: string;
  phone?: string;
  orderRef?: string;
  preferredLanguage?: LanguageCode;
}

interface UiWidgetMessage {
  id: string;
  senderRole: "customer" | "ai" | "employee";
  text: string;
  timestamp: string;
  pending?: boolean;
}

type PipelineStage =
  | "idle"
  | "listening"
  | "transcribing"
  | "thinking"
  | "translating"
  | "done";

const PIPELINE_STEPS: Array<{ id: PipelineStage; label: string }> = [
  { id: "listening", label: "Listening" },
  { id: "transcribing", label: "Transcribing" },
  { id: "thinking", label: "AI Thinking" },
  { id: "translating", label: "Localizing" },
  { id: "done", label: "Replied" },
];

const TOPIC_CHIPS = [
  {
    id: "warranty",
    label: "Warranty",
    prompt: "I need help with a warranty claim.",
    icon: ShieldCheck,
  },
  {
    id: "refund",
    label: "Refund Issue",
    prompt: "I have a refund issue I need help resolving.",
    icon: WalletCards,
  },
  {
    id: "tracking",
    label: "Order Tracking",
    prompt: "Can you help me track my order?",
    icon: Package,
  },
  {
    id: "billing",
    label: "Billing / Invoice",
    prompt: "I have a question about my billing or invoice.",
    icon: Receipt,
  },
  {
    id: "agent",
    label: "Talk to Agent",
    prompt: "I would like to speak with a human support agent.",
    icon: Headset,
  },
] as const;

const ISO_WITHOUT_TZ_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

function parseIsoDate(iso?: string | null): Date | null {
  if (!iso || typeof iso !== "string") return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;
  const normalized = ISO_WITHOUT_TZ_RE.test(trimmed) ? `${trimmed}Z` : trimmed;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatTimestamp(iso?: string | null): string {
  const date = parseIsoDate(iso);
  if (!date) return "";
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatRelativeDate(iso?: string | null): string {
  const date = parseIsoDate(iso);
  if (!date) return "Just now";
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatTicketCode(ticket?: WidgetTicket | null, fallbackId?: string | null): string {
  if (ticket?.ticket_code) {
    return ticket.ticket_code.startsWith("#")
      ? ticket.ticket_code
      : `#${ticket.ticket_code}`;
  }
  const id = ticket?.id || fallbackId;
  if (!id) return "New Issue";
  return `#${id.slice(-6).toUpperCase()}`;
}

function normalizeStatusLabel(status?: string): string {
  if (!status) return "Open";
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function statusBadgeClasses(status?: string): string {
  const s = (status || "").toLowerCase();
  if (s === "resolved" || s === "closed") {
    return "bg-success-container text-on-success-container border-accent/25";
  }
  if (s === "in_progress" || s === "in progress" || s === "assigned") {
    return "bg-primary-container text-primary border-primary/20";
  }
  if (s === "escalated" || s === "urgent") {
    return "bg-warning-container text-on-warning-container border-warning/25";
  }
  return "bg-surface-subtle text-secondary-text border-border";
}

function mapWidgetMessage(msg: WidgetMessage): UiWidgetMessage {
  return {
    id: msg.id,
    senderRole: msg.sender_role,
    text: msg.translated_text || msg.original_text,
    timestamp: formatTimestamp(msg.created_at),
  };
}

function isTicketResolved(status?: string | null): boolean {
  const s = (status || "").toLowerCase();
  return s === "resolved" || s === "closed";
}

function readStoredVisitor(): StoredVisitor | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredVisitor>;
    if (!parsed?.email || typeof parsed.email !== "string") return null;
    return {
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Guest",
      email: parsed.email.trim(),
      phone: typeof parsed.phone === "string" ? parsed.phone.trim() : "",
      orderRef: typeof parsed.orderRef === "string" ? parsed.orderRef.trim() : "",
      preferredLanguage:
        parsed.preferredLanguage &&
        CUSTOMER_LANGUAGES.some((l) => l.code === parsed.preferredLanguage)
          ? parsed.preferredLanguage
          : "en",
    };
  } catch {
    return null;
  }
}

function saveStoredVisitor(visitor: StoredVisitor) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(visitor));
  } catch {
    // ignore storage quota errors inside sandboxed iframes
  }
}

function clearStoredVisitor() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(VISITOR_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export default function WidgetPage() {
  const [hydrated, setHydrated] = useState(false);
  const [visitor, setVisitor] = useState<StoredVisitor | null>(null);
  const [language, setLanguage] = useState<LanguageCode>("en");

  // Step 1 identify form state
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [orderIdInput, setOrderIdInput] = useState("");
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [identifyError, setIdentifyError] = useState<string | null>(null);

  // Step 2 tickets & switcher
  const [tickets, setTickets] = useState<WidgetTicket[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [ticketMenuOpen, setTicketMenuOpen] = useState(false);
  const [isLoadingTickets, setIsLoadingTickets] = useState(false);

  // Step 3 chat & voice state
  const [messages, setMessages] = useState<UiWidgetMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(true);
  const [lastChannel, setLastChannel] = useState<"chat" | "voice">("chat");
  const [needsHumanTicketId, setNeedsHumanTicketId] = useState<string | null>(
    null
  );

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const localIdRef = useRef(0);
  const skipNextHistoryLoadRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ticketMenuRef = useRef<HTMLDivElement>(null);

  const activeTicket =
    tickets.find((t) => t.id === activeTicketId) ?? null;
  const activeTicketIsResolved = isTicketResolved(activeTicket?.status);

  const stopMediaTracks = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopMediaTracks();
    };
  }, [stopMediaTracks]);

  // Close ticket switcher when clicking outside
  useEffect(() => {
    if (!ticketMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        ticketMenuRef.current &&
        !ticketMenuRef.current.contains(e.target as Node)
      ) {
        setTicketMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [ticketMenuOpen]);

  const loadTickets = useCallback(
    async (email: string, autoSelectLatest = false): Promise<WidgetTicket[]> => {
      setIsLoadingTickets(true);
      try {
        const list = await fetchWidgetTickets(email);
        setTickets(list);
        if (autoSelectLatest && list.length > 0) {
          setActiveTicketId((prev) => prev ?? list[0].id);
        }
        return list;
      } catch {
        return [];
      } finally {
        setIsLoadingTickets(false);
      }
    },
    []
  );

  // Hydrate remembered visitor from localStorage
  useEffect(() => {
    const timer = setTimeout(() => {
      const stored = readStoredVisitor();
      if (stored) {
        setVisitor(stored);
        setLanguage(stored.preferredLanguage ?? "en");
        setNameInput(stored.name);
        setEmailInput(stored.email);
        setPhoneInput(stored.phone ?? "");
        setOrderIdInput(stored.orderRef ?? "");
        void loadTickets(stored.email, true);
      }
      setHydrated(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadTickets]);

  // Load ticket messages when activeTicketId changes
  useEffect(() => {
    if (!visitor || !activeTicketId) return;
    if (skipNextHistoryLoadRef.current) {
      skipNextHistoryLoadRef.current = false;
      return;
    }

    let cancelled = false;
    const loadMessages = async () => {
      setIsLoadingHistory(true);
      setErrorMessage(null);
      try {
        const history = await fetchWidgetTicketMessages(
          activeTicketId,
          visitor.email
        );
        if (cancelled) return;
        setMessages(history.map(mapWidgetMessage));
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          setActiveTicketId(null);
          setMessages([]);
          return;
        }
        setErrorMessage(
          err instanceof ApiError
            ? err.message
            : "Unable to load conversation history."
        );
      } finally {
        if (!cancelled) setIsLoadingHistory(false);
      }
    };

    void loadMessages();
    return () => {
      cancelled = true;
    };
  }, [visitor, activeTicketId]);

  // Auto-poll messages & ticket list every 5s while a ticket is open
  useEffect(() => {
    if (!visitor || !activeTicketId || isSending || isRecording) return;

    const interval = setInterval(() => {
      void (async () => {
        try {
          const [latestMessages, latestTickets] = await Promise.all([
            fetchWidgetTicketMessages(activeTicketId, visitor.email),
            fetchWidgetTickets(visitor.email).catch(() => null),
          ]);
          if (latestTickets) {
            setTickets(latestTickets);
          }
          setMessages((prev) => {
            const mapped = latestMessages.map(mapWidgetMessage);
            const hasNewEmployeeReply = mapped.some(
              (m) =>
                m.senderRole === "employee" &&
                !prev.some((existing) => existing.id === m.id)
            );
            if (hasNewEmployeeReply) {
              toast.message("New reply from a Human Support Agent");
            }
            // Keep pending local optimistic message if any
            const pending = prev.filter((m) => m.pending);
            if (
              mapped.length === prev.length - pending.length &&
              mapped.every((m, idx) => prev[idx]?.id === m.id)
            ) {
              return prev;
            }
            return [...mapped, ...pending];
          });
        } catch {
          // Silent background poll retry
        }
      })();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [visitor, activeTicketId, isSending, isRecording]);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending, isLoadingHistory, isRecording]);

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    if (visitor) {
      const updated = { ...visitor, preferredLanguage: nextLang };
      setVisitor(updated);
      saveStoredVisitor(updated);
    }
  };

  const handleIdentifySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    const trimmedEmail = emailInput.trim().toLowerCase();

    if (!trimmedName) {
      setIdentifyError("Please enter your name so we know how to address you.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setIdentifyError("Please enter a valid email address.");
      return;
    }

    setIdentifyError(null);
    setIsIdentifying(true);
    try {
      const res = await identifyWidgetVisitor({
        name: trimmedName,
        email: trimmedEmail,
        phone: phoneInput.trim() || undefined,
        order_ref: orderIdInput.trim() || undefined,
        preferred_language: language,
      });

      const resolvedName =
        res.customer?.full_name ||
        res.customer?.name ||
        res.full_name ||
        res.name ||
        trimmedName;
      const resolvedLang =
        (res.preferred_language || res.customer?.preferred_language) as
          | LanguageCode
          | undefined;
      // A language picked before starting the chat wins over the saved default.
      const nextLang =
        language === "en" &&
        resolvedLang &&
        CUSTOMER_LANGUAGES.some((l) => l.code === resolvedLang)
          ? resolvedLang
          : language;

      const savedVisitor: StoredVisitor = {
        name: resolvedName,
        email: res.email || trimmedEmail,
        phone: phoneInput.trim() || res.phone || res.customer?.phone || "",
        orderRef: orderIdInput.trim() || res.order_ref || "",
        preferredLanguage: nextLang,
      };
      setVisitor(savedVisitor);
      setLanguage(nextLang);
      saveStoredVisitor(savedVisitor);

      const initialTickets = Array.isArray(res.tickets)
        ? res.tickets
        : await loadTickets(savedVisitor.email, false);
      setTickets(initialTickets);

      const isReturning = Boolean(
        res.returning || res.is_returning || initialTickets.length > 0
      );
      if (isReturning) {
        toast.success(`Welcome back, ${resolvedName}!`);
        if (initialTickets.length > 0) {
          setActiveTicketId(initialTickets[0].id);
        }
      } else {
        toast.success(`Hi ${resolvedName}, how can we help today?`);
        setActiveTicketId(null);
        setMessages([]);
      }
    } catch (err) {
      setIdentifyError(
        err instanceof ApiError
          ? err.message
          : "Unable to connect right now. Please try again."
      );
    } finally {
      setIsIdentifying(false);
    }
  };

  const handleSwitchEmail = () => {
    stopMediaTracks();
    clearStoredVisitor();
    setVisitor(null);
    setTickets([]);
    setActiveTicketId(null);
    setMessages([]);
    setSelectedTopic(null);
    setTicketMenuOpen(false);
    setErrorMessage(null);
    setFailedMessage(null);
    setNeedsHumanTicketId(null);
    setPipelineStage("idle");
    setInput("");
    setNameInput("");
    setEmailInput("");
    setPhoneInput("");
    setOrderIdInput("");
    toast.message("Signed out of this chat session");
  };

  const sendMessage = async (
    text: string,
    options?: { isRetry?: boolean; topic?: string; channel?: "chat" | "voice" }
  ) => {
    const trimmed = text.trim();
    if (!trimmed || !visitor || isSending) return;

    const isRetry = options?.isRetry ?? false;
    const channel = options?.channel ?? lastChannel;

    setErrorMessage(null);
    setFailedMessage(null);
    setErrorRetryable(true);

    let tempId = "";
    if (!isRetry) {
      localIdRef.current += 1;
      tempId = `local-${localIdRef.current}`;
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          senderRole: "customer",
          text: trimmed,
          timestamp: "Sending…",
          pending: true,
        },
      ]);
      setInput("");
      setLastChannel("chat");
    }

    setIsSending(true);
    setPipelineStage("thinking");

    const localizeTimer =
      language !== "en"
        ? setTimeout(() => {
            setPipelineStage((curr) =>
              curr === "thinking" ? "translating" : curr
            );
          }, 850)
        : null;

    try {
      const response = await sendWidgetChat({
        email: visitor.email,
        name: visitor.name,
        phone: visitor.phone || undefined,
        order_ref: visitor.orderRef || undefined,
        topic: options?.topic || selectedTopic || undefined,
        message: trimmed,
        ticket_id: activeTicketId ?? undefined,
        preferred_language: language,
        channel,
      });

      const isNewTicket = response.ticket_id !== activeTicketId;
      if (isNewTicket) {
        skipNextHistoryLoadRef.current = true;
        setActiveTicketId(response.ticket_id);
        toast.success(
          `Ticket ${
            response.ticket_code
              ? `#${response.ticket_code}`
              : formatTicketCode(response.ticket, response.ticket_id)
          } created`
        );
      }

      const persistedUser = mapWidgetMessage(response.persisted_message);
      const aiMsg: UiWidgetMessage = {
        id: response.ai_message.id,
        senderRole: response.ai_message.sender_role || "ai",
        text: response.reply_text,
        timestamp: formatTimestamp(response.ai_message.created_at),
      };

      setMessages((prev) => {
        const withoutTemp = tempId
          ? prev.filter((m) => m.id !== tempId)
          : prev.filter(
              (m, idx) =>
                !(
                  idx === prev.length - 1 &&
                  m.senderRole === "customer" &&
                  m.text === trimmed
                )
            );
        return [...withoutTemp, persistedUser, aiMsg];
      });

      if (response.needs_human) {
        setNeedsHumanTicketId(response.ticket_id);
        toast.info("A support specialist has been alerted", {
          description: "Your conversation is queued for priority human assistance.",
        });
      }

      if (response.ticket) {
        setTickets((prev) => {
          const exists = prev.some((t) => t.id === response.ticket!.id);
          return exists
            ? prev.map((t) =>
                t.id === response.ticket!.id ? { ...t, ...response.ticket! } : t
              )
            : [response.ticket!, ...prev];
        });
      } else {
        void loadTickets(visitor.email, false);
      }

      setPipelineStage("done");
      setTimeout(() => {
        setPipelineStage((curr) => (curr === "done" ? "idle" : curr));
      }, 1600);
    } catch (err) {
      const isConfigUnavailable =
        err instanceof ApiError && err.status === 503;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId
            ? {
                ...m,
                timestamp: isConfigUnavailable ? "AI key needed" : "Retry",
                pending: false,
              }
            : m
        )
      );
      setFailedMessage(trimmed);
      setErrorRetryable(!isConfigUnavailable);
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Unable to reach Seva Setu AI. Please retry."
      );
      setPipelineStage("idle");
    } finally {
      if (localizeTimer) clearTimeout(localizeTimer);
      setIsSending(false);
    }
  };

  const handleTopicClick = (chip: (typeof TOPIC_CHIPS)[number]) => {
    setSelectedTopic(chip.label);
    if (!activeTicketId && messages.length === 0) {
      void sendMessage(chip.prompt, { topic: chip.label });
    } else {
      setInput(chip.prompt);
      inputRef.current?.focus();
    }
  };

  const handleNewIssue = () => {
    setActiveTicketId(null);
    setMessages([]);
    setSelectedTopic(null);
    setTicketMenuOpen(false);
    setErrorMessage(null);
    setFailedMessage(null);
    setNeedsHumanTicketId(null);
    setPipelineStage("idle");
    toast.message("Ready to start a new support issue");
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleSelectTicket = (ticket: WidgetTicket) => {
    setTicketMenuOpen(false);
    if (ticket.id === activeTicketId) return;
    setActiveTicketId(ticket.id);
    setErrorMessage(null);
    setFailedMessage(null);
  };

  const startVoiceRecording = async () => {
    if (isRecording || isSending) return;
    setErrorMessage(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      toast.error("Voice recording isn't supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stopMediaTracks();
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setIsRecording(false);
        if (blob.size === 0) {
          setPipelineStage("idle");
          return;
        }
        setPipelineStage("transcribing");
        try {
          const result = await transcribeWidgetVoice(
            blob,
            language,
            visitor?.email
          );
          if (result.transcript?.trim()) {
            setInput(result.transcript.trim());
            setLastChannel("voice");
            toast.success("Voice transcribed — review or press Send");
          } else {
            toast.message("No speech detected. Please try again.");
          }
          setPipelineStage("idle");
        } catch (err) {
          setPipelineStage("idle");
          setErrorRetryable(false);
          setErrorMessage(
            err instanceof ApiError
              ? err.message
              : "Voice transcription requires a configured Sarvam API key."
          );
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      setPipelineStage("listening");
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      toast.error("Microphone permission denied.");
      setPipelineStage("idle");
    }
  };

  const stopVoiceRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleChatSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleTextareaKeyDown = (
    e: ReactKeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const activeStepIndex = PIPELINE_STEPS.findIndex(
    (step) => step.id === pipelineStage
  );

  return (
    <div className="h-[100dvh] w-full bg-background flex items-center justify-center sm:p-4 overflow-hidden">
      <div className="w-full h-full sm:h-[min(720px,calc(100dvh-2rem))] sm:max-w-[460px] bg-surface sm:border sm:border-border sm:rounded-lg sm:shadow-xl flex flex-col overflow-hidden">
        {/* Top Widget Header */}
        <header className="px-4 py-3 border-b border-border bg-surface flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
              {pipelineStage !== "idle" && pipelineStage !== "done" && (
                <span
                  className="absolute inset-0 rounded-md bg-primary/30 animate-pulse-ring"
                  aria-hidden="true"
                />
              )}
              <Sparkles className="h-[18px] w-[18px] relative z-10" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-title text-title-md text-dark-text truncate">
                  Seva Setu AI
                </h1>
                <span
                  className="w-2 h-2 rounded-full bg-accent shrink-0"
                  title="Online"
                  aria-hidden="true"
                />
              </div>
              <p className="font-body text-[12px] text-secondary-text truncate">
                {visitor
                  ? `${visitor.name} • Instant support`
                  : "Multilingual AI & live support"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <LanguageSelector
              value={language}
              options={CUSTOMER_LANGUAGES}
              onChange={handleLanguageChange}
            />
            {visitor && (
              <button
                type="button"
                onClick={handleSwitchEmail}
                title="Switch email"
                aria-label="Switch email"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-border bg-background hover:bg-surface-subtle text-secondary-text hover:text-dark-text font-label text-[11px] transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden min-[390px]:inline">Switch</span>
              </button>
            )}
          </div>
        </header>

        {!hydrated ? (
          <div className="flex-1 flex flex-col gap-3 p-5 justify-center">
            <div className="h-6 w-2/3 rounded skeleton-shimmer" />
            <div className="h-10 w-full rounded skeleton-shimmer" />
            <div className="h-10 w-full rounded skeleton-shimmer" />
            <div className="h-10 w-1/2 rounded skeleton-shimmer" />
          </div>
        ) : !visitor ? (
          /* STEP 1: Quick Identify */
          <motion.div
            key="identify"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="flex-1 overflow-y-auto px-5 py-6 flex flex-col justify-between bg-background/40"
          >
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-primary-container text-primary font-label text-[11px]">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  No login required
                </span>
                <h2 className="font-headline text-headline-sm text-dark-text">
                  How can we help you today?
                </h2>
                <p className="font-body text-body-sm text-secondary-text">
                  Share your details once to chat with Seva Setu AI, track
                  existing tickets, or reach a live support agent in 5 languages.
                </p>
              </div>

              <form onSubmit={handleIdentifySubmit} className="flex flex-col gap-3.5">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-dark-text flex items-center gap-1.5">
                    <UserRound className="h-3.5 w-3.5 text-secondary-text" aria-hidden="true" />
                    Name <span className="text-error">*</span>
                  </span>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    className="w-full px-3.5 py-2.5 rounded bg-surface border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-dark-text">
                    Email <span className="text-error">*</span>
                  </span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded bg-surface border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-dark-text flex items-center gap-1">
                      <Phone className="h-3 w-3 text-secondary-text" aria-hidden="true" />
                      Phone / WhatsApp
                    </span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded bg-surface border border-border text-dark-text placeholder:text-secondary-text font-body text-body-sm focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-dark-text flex items-center gap-1">
                      <Package className="h-3 w-3 text-secondary-text" aria-hidden="true" />
                      Order ID
                    </span>
                    <input
                      type="text"
                      value={orderIdInput}
                      onChange={(e) => setOrderIdInput(e.target.value)}
                      placeholder="e.g. ORD-9102"
                      className="w-full px-3 py-2 rounded bg-surface border border-border text-dark-text placeholder:text-secondary-text font-body text-body-sm focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                    />
                  </label>
                </div>

                {identifyError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded bg-error-container text-on-error-container border border-error/20 flex items-start gap-2"
                  >
                    <AlertCircle className="h-4 w-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="font-body text-body-sm">{identifyError}</p>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={isIdentifying}
                  className="w-full mt-1"
                >
                  {isIdentifying ? "Starting chat…" : "Start Support Chat"}
                </Button>
              </form>
            </div>

            <p className="mt-6 text-center font-body text-[11px] text-secondary-text">
              Powered by Seva Setu AI • English, हिन्दी, मराठी, தமிழ் &amp; বাংলা
            </p>
          </motion.div>
        ) : (
          /* STEP 2 & 3: Ticket Switcher + Topics + Live Multilingual Chat */
          <div className="flex-1 flex flex-col min-h-0">
            {/* Compact Ticket Switcher Bar */}
            <div className="px-4 py-2 border-b border-border bg-surface-subtle/60 flex items-center justify-between gap-2 relative shrink-0">
              <div ref={ticketMenuRef} className="relative min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setTicketMenuOpen((prev) => !prev)}
                  aria-expanded={ticketMenuOpen}
                  className="inline-flex items-center gap-2 max-w-full px-2.5 py-1.5 rounded-full bg-surface border border-border hover:border-primary/50 text-dark-text transition-colors cursor-pointer"
                >
                  <Ticket className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span className="font-mono text-[11px] shrink-0">
                    {activeTicketId
                      ? formatTicketCode(activeTicket, activeTicketId)
                      : "New Issue"}
                  </span>
                  {activeTicket && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full border font-label text-[10px] shrink-0 ${statusBadgeClasses(
                        activeTicket.status
                      )}`}
                    >
                      {normalizeStatusLabel(activeTicket.status)}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-secondary-text shrink-0 transition-transform ${
                      ticketMenuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence>
                  {ticketMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      className="absolute left-0 right-0 sm:right-auto sm:w-80 top-full mt-1.5 z-30 bg-surface border border-border rounded-md shadow-lg overflow-hidden"
                    >
                      <div className="px-3 py-2 border-b border-border flex items-center justify-between bg-background">
                        <span className="font-label text-[11px] text-secondary-text uppercase tracking-wide">
                          Your Tickets ({tickets.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleNewIssue}
                          className="inline-flex items-center gap-1 text-primary hover:text-primary-hover font-label text-[11px] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          New Issue
                        </button>
                      </div>

                      <div className="max-h-60 overflow-y-auto divide-y divide-border">
                        {isLoadingTickets && tickets.length === 0 ? (
                          <div className="p-3 text-center font-body text-body-sm text-secondary-text">
                            Loading tickets…
                          </div>
                        ) : tickets.length === 0 ? (
                          <div className="p-4 text-center font-body text-body-sm text-secondary-text">
                            No past tickets yet. Start chatting below!
                          </div>
                        ) : (
                          tickets.map((t) => {
                            const selected = t.id === activeTicketId;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => handleSelectTicket(t)}
                                className={`w-full text-left px-3 py-2.5 hover:bg-surface-subtle transition-colors flex flex-col gap-1 cursor-pointer ${
                                  selected ? "bg-primary-container/35" : ""
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[11px] text-dark-text">
                                    {formatTicketCode(t)}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full border font-label text-[10px] ${statusBadgeClasses(
                                      t.status
                                    )}`}
                                  >
                                    {normalizeStatusLabel(t.status)}
                                  </span>
                                </div>
                                <p className="font-body text-body-sm text-dark-text truncate">
                                  {t.title || t.subject || t.category || "Support Request"}
                                </p>
                                <span className="font-body text-[11px] text-secondary-text">
                                  Updated {formatRelativeDate(t.updated_at || t.created_at)}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={handleNewIssue}
                disabled={isSending || isRecording}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-surface border border-border hover:border-primary hover:text-primary text-dark-text font-label text-[11px] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Issue</span>
              </button>
            </div>

            {/* Live AI Pipeline Rail */}
            <AnimatePresence initial={false}>
              {pipelineStage !== "idle" && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden border-b border-border bg-primary-container/25 px-4 shrink-0"
                >
                  <div className="py-2 flex items-center justify-between gap-1.5 overflow-x-auto">
                    {PIPELINE_STEPS.map((step, idx) => {
                      const isActive = step.id === pipelineStage;
                      const isComplete =
                        activeStepIndex > idx || pipelineStage === "done";
                      return (
                        <div
                          key={step.id}
                          className="flex items-center gap-1 shrink-0"
                        >
                          <span
                            className={`w-2 h-2 rounded-full transition-colors ${
                              isComplete
                                ? "bg-accent"
                                : isActive
                                ? "bg-primary animate-pulse"
                                : "bg-border-strong"
                            }`}
                          />
                          <span
                            className={`font-label text-[10px] ${
                              isActive
                                ? "text-primary"
                                : isComplete
                                ? "text-accent-text"
                                : "text-secondary-text"
                            }`}
                          >
                            {step.label}
                          </span>
                          {idx < PIPELINE_STEPS.length - 1 && (
                            <span
                              className="w-3 h-px bg-border mx-0.5"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Specialist Alert Banner */}
            <AnimatePresence initial={false}>
              {needsHumanTicketId &&
                needsHumanTicketId === activeTicketId &&
                !activeTicketIsResolved && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden border-b border-warning/30 bg-warning-container px-4 shrink-0"
                  >
                    <div className="py-2 flex items-center gap-2 text-on-warning-container">
                      <Headset
                        className="h-4 w-4 text-warning shrink-0"
                        aria-hidden="true"
                      />
                      <p className="font-label text-[12px]">
                        A support specialist has been alerted and will join this
                        chat shortly.
                      </p>
                    </div>
                  </motion.div>
                )}
            </AnimatePresence>

            {/* Resolution Banner */}
            <AnimatePresence initial={false}>
              {activeTicketIsResolved && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden border-b border-accent/25 bg-success-container px-4 shrink-0"
                >
                  <div className="py-2.5 flex items-center gap-2 text-on-success-container">
                    <CheckCircle2
                      className="h-4 w-4 text-success shrink-0"
                      aria-hidden="true"
                    />
                    <p className="font-body text-[12px]">
                      Ticket resolved — resolution summary queued for{" "}
                      <span className="font-label">{visitor.email}</span>.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Messages Log */}
            <div
              role="log"
              aria-live="polite"
              className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-background/50 min-h-0"
            >
              {isLoadingHistory ? (
                <div
                  className="flex flex-col gap-3 py-2"
                  aria-label="Loading conversation history"
                >
                  <div className="self-end w-2/3 h-11 rounded-md skeleton-shimmer" />
                  <div className="self-start w-4/5 h-16 rounded-md skeleton-shimmer" />
                  <div className="self-end w-1/2 h-10 rounded-md skeleton-shimmer" />
                </div>
              ) : messages.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="my-auto flex flex-col items-center text-center gap-3 py-4"
                >
                  <span className="w-11 h-11 rounded-full bg-primary-container text-primary flex items-center justify-center">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="max-w-xs flex flex-col gap-1">
                    <p className="font-title text-title-md text-dark-text">
                      Hi {visitor.name}, pick a topic
                    </p>
                    <p className="font-body text-body-sm text-secondary-text">
                      Tap a quick topic below, type your issue, or use voice in
                      English, Hindi, Marathi, Tamil, or Bengali.
                    </p>
                  </div>
                </motion.div>
              ) : (
                <AnimatePresence initial={false}>
                  {messages.map((msg) => {
                    const isCustomer = msg.senderRole === "customer";
                    const isHumanAgent = msg.senderRole === "employee";
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 10, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 30,
                        }}
                        className={`flex flex-col max-w-[86%] ${
                          isCustomer ? "self-end items-end" : "self-start items-start"
                        }`}
                      >
                        {!isCustomer && (
                          <span
                            className={`mb-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[10px] ${
                              isHumanAgent
                                ? "bg-accent-container text-accent-text border border-accent/25"
                                : "text-secondary-text"
                            }`}
                          >
                            {isHumanAgent ? (
                              <>
                                <Headset className="h-3 w-3" aria-hidden="true" />
                                Human Agent
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
                                Seva Setu AI
                              </>
                            )}
                          </span>
                        )}

                        <div
                          className={`rounded-md px-3.5 py-2.5 text-body-md whitespace-pre-wrap break-words ${
                            isCustomer
                              ? "bg-primary text-on-primary"
                              : isHumanAgent
                              ? "bg-accent-container/70 border border-accent/30 text-on-accent-container"
                              : "bg-surface border border-border text-dark-text"
                          }`}
                        >
                          <p>{msg.text}</p>
                          {msg.timestamp && (
                            <span
                              className={`mt-1 font-body text-[11px] inline-flex items-center gap-1 ${
                                isCustomer
                                  ? "text-on-primary/80"
                                  : isHumanAgent
                                  ? "text-accent-text/80"
                                  : "text-secondary-text"
                              }`}
                            >
                              {!isCustomer && !isHumanAgent && (
                                <CheckCircle2
                                  className="h-3 w-3 text-accent"
                                  aria-hidden="true"
                                />
                              )}
                              {msg.timestamp}
                            </span>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}

              {/* Voice Recording Waveform Banner */}
              <AnimatePresence>
                {isRecording && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="self-center flex items-center gap-3 px-4 py-2 rounded-full bg-error-container text-on-error-container border border-error/20"
                  >
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-error" />
                    </span>
                    <div
                      className="flex items-center gap-1 h-4"
                      aria-hidden="true"
                    >
                      {[0, 1, 2, 3, 4, 5, 6].map((bar) => (
                        <span
                          key={bar}
                          className="w-1 h-full rounded-full bg-error animate-waveform-bar"
                          style={{ animationDelay: `${bar * 0.09}s` }}
                        />
                      ))}
                    </div>
                    <span className="font-mono text-mono-sm tabular-nums">
                      {formatDuration(recordSeconds)}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Animated AI Thinking Dots */}
              {isSending && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  role="status"
                  className="self-start bg-surface border border-border text-secondary-text rounded-md px-3.5 py-2.5 text-body-sm inline-flex items-center gap-2.5"
                >
                  <span
                    className="inline-flex items-center gap-1"
                    aria-hidden="true"
                  >
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
                        transition={{
                          repeat: Infinity,
                          duration: 0.9,
                          delay: dot * 0.15,
                        }}
                        className="w-1.5 h-1.5 rounded-full bg-primary"
                      />
                    ))}
                  </span>
                  <span>
                    {pipelineStage === "translating"
                      ? "Localizing reply…"
                      : "Seva Setu AI is thinking…"}
                  </span>
                </motion.div>
              )}

              {errorMessage && (
                <motion.div
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: [0, 5, -5, 0] }}
                  transition={{ duration: 0.35 }}
                  role="alert"
                  className="p-3 rounded bg-error-container text-on-error-container border border-border flex items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle
                      className="h-4 w-4 text-error shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="font-body text-body-sm break-words">
                      {errorMessage}
                    </p>
                  </div>
                  {failedMessage && errorRetryable && (
                    <button
                      type="button"
                      onClick={() =>
                        void sendMessage(failedMessage, { isRetry: true })
                      }
                      disabled={isSending}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface border border-border text-dark-text font-label text-[11px] hover:bg-surface-subtle shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Retry
                    </button>
                  )}
                </motion.div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Topic Chips */}
            <div className="px-3.5 py-2 border-t border-border bg-surface flex items-center gap-1.5 overflow-x-auto shrink-0">
              {TOPIC_CHIPS.map((chip) => {
                const Icon = chip.icon;
                const isSelected = selectedTopic === chip.label;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    disabled={isSending || isRecording}
                    onClick={() => handleTopicClick(chip)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-body text-[12px] shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? "border-primary bg-primary-container text-primary"
                        : "border-border bg-background hover:border-primary hover:text-primary text-dark-text"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Chat Composer with Voice Mic */}
            <form
              onSubmit={handleChatSubmit}
              className="px-3.5 py-2.5 border-t border-border bg-surface flex items-end gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() =>
                  isRecording
                    ? stopVoiceRecording()
                    : void startVoiceRecording()
                }
                disabled={isSending}
                aria-label={
                  isRecording ? "Stop voice recording" : "Record voice message"
                }
                title={isRecording ? "Stop recording" : "Speak your message"}
                className={`relative shrink-0 h-10 w-10 rounded flex items-center justify-center border transition-colors cursor-pointer disabled:opacity-50 ${
                  isRecording
                    ? "bg-error text-on-error border-error"
                    : "bg-background text-accent-text border-border hover:border-accent"
                }`}
              >
                {isRecording && (
                  <span
                    className="absolute inset-0 rounded bg-error/40 animate-pulse-ring"
                    aria-hidden="true"
                  />
                )}
                {isRecording ? (
                  <Square
                    className="h-4 w-4 relative z-10 fill-current"
                    aria-hidden="true"
                  />
                ) : (
                  <Mic className="h-4 w-4 relative z-10" aria-hidden="true" />
                )}
              </button>

              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                disabled={isSending || isRecording}
                placeholder={
                  isRecording
                    ? "Listening… tap stop when finished"
                    : "Type your message…"
                }
                aria-label="Chat message input"
                className="flex-1 resize-none px-3 py-2 rounded bg-background border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60 max-h-28"
              />

              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!input.trim() || isSending || isRecording}
                aria-label="Send message"
                className="h-10 px-3 shrink-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
