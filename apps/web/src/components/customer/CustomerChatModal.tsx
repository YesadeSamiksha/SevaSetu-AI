"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { ApiError } from "@/lib/api/client";
import type { LanguageCapability } from "@/lib/api/customer";
import {
  fetchTicketMessages,
  sendCustomerAiChat,
  speakCustomerText,
  transcribeCustomerVoice,
  type BackendChatMessage,
} from "@/lib/api/customer-chat";
import { clearAuthToken } from "@/lib/auth-storage";
import { CUSTOMER_UI_EN, type CustomerUiDictionary } from "@/lib/i18n/customer-ui";
import { CUSTOMER_LANGUAGES } from "@/lib/mock-customer-data";
import type { ChatMessage, LanguageCode } from "@/types/dashboard";

interface CustomerChatModalProps {
  open: boolean;
  initialTopic?: string;
  language: LanguageCode;
  spokenLanguage?: LanguageCode;
  languages?: LanguageCapability[];
  t?: CustomerUiDictionary;
  onLanguageChange: (code: LanguageCode) => void;
  onSpokenLanguageChange?: (code: LanguageCode) => void;
  ticketId: string | null;
  onTicketIdChange: (ticketId: string | null) => void;
  onClose: () => void;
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

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CustomerChatModal({
  open,
  initialTopic,
  language,
  spokenLanguage = language,
  languages,
  t = CUSTOMER_UI_EN,
  onLanguageChange,
  onSpokenLanguageChange,
  ticketId,
  onTicketIdChange,
  onClose,
}: CustomerChatModalProps) {
  const capabilityList: LanguageCapability[] =
    languages && languages.length > 0
      ? languages
      : CUSTOMER_LANGUAGES.map((l) => ({
          code: l.code,
          bcp47: `${l.code}-IN`,
          label: l.label,
          chat: true,
          translation: true,
          stt: true,
          tts: true,
        }));
  const chatOptions = capabilityList
    .filter((l) => l.chat && l.translation)
    .map((l) => ({ code: l.code as LanguageCode, label: l.label, greeting: "" }));
  const spokenOptions = capabilityList.filter((l) => l.stt);
  const quickPrompts = [t.quickPrompt1, t.quickPrompt2, t.quickPrompt3];
  const responseCap = capabilityList.find((l) => l.code === language);
  const spokenCap = capabilityList.find((l) => l.code === spokenLanguage);
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(() =>
    initialTopic ? `I need help with: ${initialTopic}` : ""
  );
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(true);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const [playingTtsId, setPlayingTtsId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const localIdRef = useRef(0);
  const sendingRef = useRef(false);
  const skipNextHistoryLoadRef = useRef(false);
  const ttsCacheRef = useRef<Map<string, Blob>>(new Map());
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioUrlRef = useRef<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopMediaTracks = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const stopActiveAudio = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    setPlayingTtsId(null);
  };

  useEffect(() => {
    return () => {
      stopMediaTracks();
      stopActiveAudio();
    };
  }, []);

  useEffect(() => {
    if (open) return;
    const id = setTimeout(() => {
      stopActiveAudio();
    }, 0);
    return () => clearTimeout(id);
  }, [open]);

  const handleSpeakMessage = async (msgId: string, text: string) => {
    if (playingTtsId === msgId) {
      stopActiveAudio();
      return;
    }
    if (loadingTtsId) return;

    stopActiveAudio();
    setLoadingTtsId(msgId);
    setErrorMessage(null);
    try {
      const cacheKey = `${msgId}:${language}`;
      let audioBlob = ttsCacheRef.current.get(cacheKey);
      if (!audioBlob) {
        audioBlob = await speakCustomerText(text, language);
        ttsCacheRef.current.set(cacheKey, audioBlob);
      }
      const url = URL.createObjectURL(audioBlob);
      const audio = new Audio(url);
      activeAudioRef.current = audio;
      activeAudioUrlRef.current = url;

      audio.onended = () => {
        if (activeAudioRef.current === audio) {
          stopActiveAudio();
        }
      };
      audio.onerror = () => {
        if (activeAudioRef.current === audio) {
          stopActiveAudio();
        }
        setErrorMessage("Unable to play synthesized audio in this browser.");
      };
      setPlayingTtsId(msgId);
      setLoadingTtsId(null);
      await audio.play();
    } catch (err) {
      setLoadingTtsId(null);
      stopActiveAudio();
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        onClose();
        router.replace("/login");
        return;
      }
      setErrorMessage(
        err instanceof ApiError ? err.message : "Voice synthesis unavailable."
      );
    }
  };

  // Lock body scroll & close on Escape
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 120);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  // Load existing conversation messages when ticketId is present
  useEffect(() => {
    if (!open || !ticketId) return;
    if (skipNextHistoryLoadRef.current) {
      skipNextHistoryLoadRef.current = false;
      return;
    }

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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending, isLoadingHistory, isRecording]);

  const sendMessage = async (text: string, isRetry = false) => {
    const trimmed = text.trim();
    if (!trimmed || isSending || sendingRef.current) return;
    sendingRef.current = true;

    setErrorMessage(null);
    setFailedMessage(null);
    setErrorRetryable(true);

    let tempId = "";
    if (!isRetry) {
      localIdRef.current += 1;
      tempId = `local-${localIdRef.current}`;
      const optimisticUserMsg: ChatMessage = {
        id: tempId,
        sender: "user",
        text: trimmed,
        timestamp: t.sendingLabel,
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);
      setInput("");
    }

    setIsSending(true);
    setPipelineStage("thinking");

    const localizeTimer =
      language !== "en"
        ? setTimeout(() => {
            setPipelineStage((curr) => (curr === "thinking" ? "translating" : curr));
          }, 900)
        : null;

    try {
      const response = await sendCustomerAiChat({
        message: trimmed,
        ticket_id: ticketId ?? undefined,
        preferred_language: language,
        spoken_language: spokenLanguage,
      });

      if (response.ticket_id !== ticketId) {
        skipNextHistoryLoadRef.current = true;
        onTicketIdChange(response.ticket_id);
        toast.success(`Ticket #${response.ticket_id.slice(-6).toUpperCase()} created`);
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
      setPipelineStage("done");
      setTimeout(() => {
        setPipelineStage((curr) => (curr === "done" ? "idle" : curr));
      }, 1800);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        onClose();
        router.replace("/login");
        return;
      }
      const isConfigUnavailable =
        err instanceof ApiError && err.status === 503;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId
            ? {
                ...m,
                timestamp: isConfigUnavailable ? "AI key needed" : "Retry AI",
              }
            : m
        )
      );
      setFailedMessage(trimmed);
      setErrorRetryable(!isConfigUnavailable);
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Unable to reach AI assistant. Please retry."
      );
      setPipelineStage("idle");
    } finally {
      if (localizeTimer) clearTimeout(localizeTimer);
      setIsSending(false);
    }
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
          const result = await transcribeCustomerVoice(blob, language);
          if (result.transcript?.trim()) {
            setInput(result.transcript.trim());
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
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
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
    setPipelineStage("idle");
    toast.message("Started a fresh support thread");
  };

  const activeStepIndex = PIPELINE_STEPS.findIndex((s) => s.id === pipelineStage);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="AI Support Assistant"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e: React.MouseEvent<HTMLDivElement>) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/45 backdrop-blur-[2px] p-2 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="w-full max-w-xl bg-surface border border-border rounded-md shadow-xl flex flex-col max-h-[90vh] sm:max-h-[85vh] overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-background">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="relative w-8 h-8 rounded bg-primary-container text-primary flex items-center justify-center shrink-0">
                  {pipelineStage !== "idle" && pipelineStage !== "done" && (
                    <span
                      className="absolute inset-0 rounded bg-primary/30 animate-pulse-ring"
                      aria-hidden="true"
                    />
                  )}
                  <Bot className="h-[18px] w-[18px] relative z-10" aria-hidden="true" />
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
                    Powered by Sarvam AI • English, Hindi, Marathi, Tamil &amp; Bengali
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <LanguageSelector
                  value={language}
                  options={CUSTOMER_LANGUAGES}
                  onChange={onLanguageChange}
                />
                {ticketId && (
                  <button
                    type="button"
                    onClick={handleNewChat}
                    disabled={isSending || isRecording}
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

            {/* Live AI Flow Pipeline Rail */}
            <AnimatePresence initial={false}>
              {pipelineStage !== "idle" && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden border-b border-border bg-primary-container/25 px-4 sm:px-5"
                >
                  <div className="py-2 flex items-center justify-between gap-2 overflow-x-auto">
                    {PIPELINE_STEPS.map((step, idx) => {
                      const isActive = step.id === pipelineStage;
                      const isComplete = activeStepIndex > idx || pipelineStage === "done";
                      return (
                        <div key={step.id} className="flex items-center gap-1.5 shrink-0">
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
                            className={`font-label text-[11px] ${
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
                            <span className="w-4 h-px bg-border mx-0.5" aria-hidden="true" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Messages Area */}
            <div
              role="log"
              aria-live="polite"
              className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3 bg-background/50 min-h-[260px]"
            >
              {isLoadingHistory ? (
                <div className="flex flex-col gap-3 py-2" aria-label="Loading conversation history">
                  <div className="self-end w-2/3 h-11 rounded-md skeleton-shimmer" />
                  <div className="self-start w-4/5 h-16 rounded-md skeleton-shimmer" />
                  <div className="self-end w-1/2 h-10 rounded-md skeleton-shimmer" />
                </div>
              ) : messages.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="my-auto text-center max-w-sm mx-auto flex flex-col gap-2"
                >
                  <p className="font-title text-title-md text-dark-text">
                    Start a conversation
                  </p>
                  <p className="font-body text-body-sm text-secondary-text">
                    Type or tap the microphone to describe your complaint in
                    English, Hindi, Marathi, Tamil, or Bengali.
                  </p>
                </motion.div>
              ) : (
                <AnimatePresence initial={false}>
                  {messages.map((msg) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 30 }}
                      className={`flex flex-col max-w-[85%] rounded-md px-3.5 py-2.5 text-body-md whitespace-pre-wrap break-words ${
                        msg.sender === "user"
                          ? "self-end bg-primary text-on-primary"
                          : "self-start bg-surface border border-border text-dark-text"
                      }`}
                    >
                      <p>{msg.text}</p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        {msg.timestamp && (
                          <span
                            className={`font-body text-[11px] inline-flex items-center gap-1 ${
                              msg.sender === "user"
                                ? "text-on-primary/80"
                                : "text-secondary-text"
                            }`}
                          >
                            {msg.sender === "ai" && (
                              <CheckCircle2 className="h-3 w-3 text-accent" aria-hidden="true" />
                            )}
                            {msg.timestamp}
                          </span>
                        )}
                        {msg.sender === "ai" && (
                          <button
                            type="button"
                            disabled={loadingTtsId !== null && loadingTtsId !== msg.id}
                            onClick={() => void handleSpeakMessage(msg.id, msg.text)}
                            aria-label={
                              playingTtsId === msg.id
                                ? "Stop audio"
                                : loadingTtsId === msg.id
                                  ? "Loading audio"
                                  : t.listen
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border bg-background hover:border-primary text-[11px] font-label text-dark-text cursor-pointer disabled:opacity-50"
                          >
                            <Volume2 className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {loadingTtsId === msg.id
                                ? "Loading…"
                                : playingTtsId === msg.id
                                  ? "Stop"
                                  : t.listen}
                            </span>
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}

              {/* Voice Recording Waveform Banner */}
              <AnimatePresence>
                {isRecording && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="self-center flex items-center gap-3 px-4 py-2.5 rounded-full bg-error-container text-on-error-container border border-error/20"
                  >
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-error" />
                    </span>
                    <div className="flex items-center gap-1 h-5" aria-hidden="true">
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
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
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
                  {failedMessage && errorRetryable && (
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
                </motion.div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Quick Prompts */}
            <div className="px-4 sm:px-5 py-2.5 border-t border-border bg-surface flex flex-wrap items-center gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isSending || isRecording}
                  onClick={() => void sendMessage(prompt)}
                  className="px-2.5 py-1 rounded-full border border-border bg-background hover:border-primary hover:text-primary text-dark-text font-body text-body-sm transition-colors duration-state-change cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Input Form with Voice Recorder */}
            <form
              onSubmit={handleSubmit}
              className="px-4 sm:px-5 py-3 border-t border-border bg-surface flex items-end gap-2"
            >
              <button
                type="button"
                onClick={() =>
                  isRecording ? stopVoiceRecording() : void startVoiceRecording()
                }
                disabled={isSending}
                aria-label={isRecording ? "Stop voice recording" : "Record voice message"}
                title={isRecording ? "Stop recording" : "Speak your complaint"}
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
                  <Square className="h-4 w-4 relative z-10 fill-current" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4 relative z-10" aria-hidden="true" />
                )}
              </button>

              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isSending || isRecording}
                placeholder={
                  isRecording
                    ? "Listening… tap stop when finished"
                    : "Type your message… (Enter to send)"
                }
                aria-label="Chat message input"
                className="flex-1 resize-none px-3.5 py-2 rounded bg-background border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-60"
              />

              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!input.trim() || isSending || isRecording}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Send</span>
              </Button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
