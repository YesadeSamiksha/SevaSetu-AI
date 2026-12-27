"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bot,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { ApiError } from "@/lib/api/client";
import {
  fetchTicketMessages,
  sendCustomerAiChat,
  speakCustomerText,
  transcribeCustomerVoice,
  type BackendChatMessage,
} from "@/lib/api/customer-chat";
import { clearAuthToken } from "@/lib/auth-storage";
import { CUSTOMER_LANGUAGES } from "@/lib/mock-customer-data";
import type { ChatMessage, LanguageCode } from "@/types/dashboard";

interface CustomerChatModalProps {
  open: boolean;
  initialTopic?: string;
  language: LanguageCode;
  onLanguageChange: (code: LanguageCode) => void;
  ticketId: string | null;
  onTicketIdChange: (ticketId: string | null) => void;
  onClose: () => void;
}

const CHAT_LANGUAGES = CUSTOMER_LANGUAGES;

const quickPrompts = [
  "Check my order or complaint status",
  "I was charged twice on my invoice",
  "Escalate my request to support",
];

const ISO_WITHOUT_TZ_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

function formatTimestamp(iso?: string | null): string {
  if (!iso || typeof iso !== "string") return "";
  const trimmed = iso.trim();
  if (!trimmed) return "";
  // Interpret naive ISO-8601 timestamps from the backend as UTC.
  const normalized = ISO_WITHOUT_TZ_RE.test(trimmed)
    ? `${trimmed}Z`
    : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function mapBackendMessage(msg: BackendChatMessage): ChatMessage {
  return {
    id: msg.id,
    sender:
      msg.sender_role === "ai"
        ? "ai"
        : msg.sender_role === "employee"
        ? "employee"
        : "user",
    text: msg.translated_text || msg.original_text,
    timestamp: formatTimestamp(msg.created_at),
  };
}

export function CustomerChatModal({
  open,
  initialTopic,
  language,
  onLanguageChange,
  ticketId,
  onTicketIdChange,
  onClose,
}: CustomerChatModalProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(() =>
    initialTopic ? `I need help with: ${initialTopic}` : ""
  );
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const localIdRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  // Load existing conversation messages when ticketId is present
  useEffect(() => {
    if (!open || !ticketId) return;

    let cancelled = false;
    const loadHistory = async () => {
      setIsLoadingHistory(true);
      setErrorMessage(null);
      try {
        const history = await fetchTicketMessages(ticketId);
        if (cancelled) return;
        setMessages(history.map(mapBackendMessage));
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          onClose();
          router.replace("/login");
          return;
        }
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          onTicketIdChange(null);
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

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [open, ticketId, onClose, onTicketIdChange, router]);

  // Smooth scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending, isLoadingHistory]);

  // Release microphone stream if modal closes or unmounts while recording
  useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  if (!open) return null;

  const sendMessage = async (text: string, isRetry = false) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    setErrorMessage(null);
    setFailedMessage(null);

    let tempId = "";
    if (!isRetry) {
      localIdRef.current += 1;
      tempId = `local-${localIdRef.current}`;
      const optimisticUserMsg: ChatMessage = {
        id: tempId,
        sender: "user",
        text: trimmed,
        timestamp: "Sending…",
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);
      setInput("");
    }

    setIsSending(true);
    try {
      const response = await sendCustomerAiChat({
        message: trimmed,
        ticket_id: ticketId ?? undefined,
        preferred_language: language,
      });

      if (response.ticket_id !== ticketId) {
        onTicketIdChange(response.ticket_id);
      }

      const persistedUser = mapBackendMessage(response.persisted_message);
      const aiMsg: ChatMessage = {
        id: response.ai_message.id,
        sender: "ai",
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
                  m.sender === "user" &&
                  m.text === trimmed
                )
            );
        return [...withoutTemp, persistedUser, aiMsg];
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        onClose();
        router.replace("/login");
        return;
      }
      // Preserve customer message on failure and offer retry
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, timestamp: "Saved • Retry AI" } : m
        )
      );
      setFailedMessage(trimmed);
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Unable to reach AI assistant. Please retry."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleNewChat = () => {
    onTicketIdChange(null);
    setMessages([]);
    setErrorMessage(null);
    setFailedMessage(null);
  };

  const handleToggleRecording = async () => {
    if (isTranscribing || isSending) return;
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorMessage(
        "Voice recording is not supported in this browser. Please type your message."
      );
      return;
    }
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size === 0) return;
        setIsTranscribing(true);
        try {
          const ext = mimeType.includes("webm") ? "webm" : "m4a";
          const res = await transcribeCustomerVoice(
            blob,
            `voice.${ext}`,
            language
          );
          if (res.transcript.trim()) {
            setInput((prev) =>
              prev.trim() ? `${prev.trim()} ${res.transcript.trim()}` : res.transcript.trim()
            );
          }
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
              : "Voice transcription failed. Please try typing."
          );
        } finally {
          setIsTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setErrorMessage(
        "Microphone access was denied or unavailable. Please allow microphone permission."
      );
    }
  };

  const handleSpeakMessage = async (msgId: string, text: string) => {
    if (speakingMessageId) return;
    setSpeakingMessageId(msgId);
    setErrorMessage(null);
    try {
      const audioBlob = await speakCustomerText(text, language);
      const url = URL.createObjectURL(audioBlob);
      const audio = new Audio(url);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setSpeakingMessageId(null);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setSpeakingMessageId(null);
      };
      await audio.play();
    } catch (err) {
      setSpeakingMessageId(null);
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        onClose();
        router.replace("/login");
        return;
      }
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Unable to play voice response."
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Support Assistant"
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/40 p-2 sm:p-4"
    >
      <div className="w-full max-w-xl bg-surface border border-border rounded-md shadow-lg flex flex-col max-h-[90vh] sm:max-h-[85vh] overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-background">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded bg-primary-container text-primary flex items-center justify-center shrink-0">
              <Bot className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-title text-title-md text-dark-text truncate">
                  Seva Setu AI Assistant
                </h3>
                {ticketId && (
                  <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-mono text-[11px] shrink-0">
                    Ticket #{ticketId.slice(-6).toUpperCase()}
                  </span>
                )}
              </div>
              <p className="font-body text-body-sm text-secondary-text truncate">
                Powered by Sarvam AI • 11 Indian Languages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSelector
              value={language}
              options={CHAT_LANGUAGES}
              onChange={onLanguageChange}
            />
            {ticketId && (
              <button
                type="button"
                onClick={handleNewChat}
                disabled={isSending}
                title="Start a new conversation"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border bg-surface text-dark-text hover:bg-surface-subtle font-label text-label-sm cursor-pointer disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">New</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="p-1.5 rounded text-secondary-text hover:text-dark-text hover:bg-surface-subtle cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3 bg-background/50 min-h-[260px]">
          {isLoadingHistory ? (
            <div className="my-auto text-center text-body-sm text-secondary-text">
              Loading conversation history…
            </div>
          ) : messages.length === 0 ? (
            <div className="my-auto text-center max-w-sm mx-auto flex flex-col gap-2">
              <p className="font-title text-title-md text-dark-text">
                Start a conversation
              </p>
              <p className="font-body text-body-sm text-secondary-text">
                Ask about your complaints, orders, or billing in English, Hindi,
                or Marathi.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col max-w-[85%] rounded-md px-3.5 py-2.5 text-body-md whitespace-pre-wrap break-words ${
                  msg.sender === "user"
                    ? "self-end bg-primary text-on-primary"
                    : "self-start bg-surface border border-border text-dark-text"
                }`}
              >
                <p>{msg.text}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {msg.sender === "employee" && (
                      <span className="font-label text-[10px] uppercase tracking-wide text-primary">
                        Support Specialist
                      </span>
                    )}
                    {msg.timestamp && (
                      <span
                        className={`font-body text-[11px] ${
                          msg.sender === "user"
                            ? "text-on-primary/80"
                            : "text-secondary-text"
                        }`}
                      >
                        {msg.timestamp}
                      </span>
                    )}
                  </div>
                  {(msg.sender === "ai" || msg.sender === "employee") && (
                    <button
                      type="button"
                      disabled={speakingMessageId !== null}
                      onClick={() => void handleSpeakMessage(msg.id, msg.text)}
                      aria-label="Listen to reply"
                      className="inline-flex items-center gap-1 font-label text-[11px] text-secondary-text hover:text-primary cursor-pointer disabled:opacity-50"
                    >
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      <span>{speakingMessageId === msg.id ? "Playing…" : "Listen"}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          {isSending && (
            <div
              role="status"
              className="self-start bg-surface border border-border text-secondary-text rounded-md px-3.5 py-2 text-body-sm"
            >
              Seva Setu AI is thinking…
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded bg-error-container text-on-error-container border border-border flex items-center justify-between gap-3"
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
              {failedMessage && (
                <button
                  type="button"
                  onClick={() => void sendMessage(failedMessage, true)}
                  disabled={isSending}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface border border-border text-dark-text font-label text-label-sm hover:bg-surface-subtle shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Quick Prompts */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-border bg-surface flex flex-wrap items-center gap-1.5">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending}
              onClick={() => void sendMessage(prompt)}
              className="px-2.5 py-1 rounded-full border border-border bg-background hover:border-primary text-dark-text font-body text-body-sm transition-colors duration-state-change cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="px-4 sm:px-5 py-3 border-t border-border bg-surface flex items-end gap-2"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSending}
            placeholder="Type your message… (Enter to send, Shift+Enter for newline)"
            aria-label="Chat message input"
            className="flex-1 resize-none px-3.5 py-2 rounded bg-background border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60"
          />

          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isSending || isTranscribing}
            onClick={() => void handleToggleRecording()}
            aria-label={isRecording ? "Stop recording" : "Record voice message"}
            title={isRecording ? "Stop recording" : "Speak in your language"}
          >
            {isRecording ? (
              <Square className="h-4 w-4 text-error" aria-hidden="true" />
            ) : (
              <Mic className="h-4 w-4 text-primary" aria-hidden="true" />
            )}
          </Button>

          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!input.trim() || isSending || isTranscribing}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
