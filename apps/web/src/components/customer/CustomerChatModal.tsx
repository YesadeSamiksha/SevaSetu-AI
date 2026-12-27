"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Mic, MicOff, PlusCircle, Send, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  CUSTOMER_LANGUAGES,
  MOCK_AI_REPLIES,
} from "@/lib/mock-customer-data";
import type { ChatMessage, LanguageCode } from "@/types/dashboard";

interface CustomerChatModalProps {
  open: boolean;
  initialMode: "chat" | "voice";
  initialTopic?: string;
  language: LanguageCode;
  onClose: () => void;
  onCreateMockComplaint: (summary: string) => void;
}

const quickPrompts = [
  "Check status of #SS-4821",
  "Request refund for ORD-9102",
  "Download GST invoice",
];

export function CustomerChatModal({
  open,
  initialMode,
  initialTopic,
  language,
  onClose,
  onCreateMockComplaint,
}: CustomerChatModalProps) {
  const activeLang =
    CUSTOMER_LANGUAGES.find((l) => l.code === language) ?? CUSTOMER_LANGUAGES[0];

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "m-welcome",
      sender: "ai",
      text: initialTopic
        ? `${activeLang.greeting} (Topic: ${initialTopic})`
        : activeLang.greeting,
      timestamp: "Just now",
    },
  ]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [voiceActive, setVoiceActive] = useState(initialMode === "voice");
  const [complaintLogged, setComplaintLogged] = useState(false);

  const msgCounterRef = useRef(1);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const nextId = (prefix: string) => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isThinking) return;

    const userMsg: ChatMessage = {
      id: nextId("u"),
      sender: "user",
      text: trimmed,
      timestamp: "Just now",
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsThinking(true);

    setTimeout(() => {
      const replyMsg: ChatMessage = {
        id: nextId("a"),
        sender: "ai",
        text: MOCK_AI_REPLIES[language],
        timestamp: "Just now",
      };
      setMessages((prev) => [...prev, replyMsg]);
      setIsThinking(false);
    }, 550);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleLogAsComplaint = () => {
    const lastUserMessage = [...messages]
      .reverse()
      .find((m) => m.sender === "user");
    const summary =
      lastUserMessage?.text ??
      initialTopic ??
      "New support inquiry from AI Assistant";
    onCreateMockComplaint(summary);
    setComplaintLogged(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Support Assistant"
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/40 p-4"
    >
      <div className="w-full max-w-xl bg-surface border border-border rounded-md shadow-lg flex flex-col max-h-[85vh] overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 bg-background">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded bg-primary-container text-primary flex items-center justify-center">
              <Bot className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-title text-title-md text-dark-text">
                Seva Setu AI Assistant
              </h3>
              <p className="font-body text-body-sm text-secondary-text">
                {activeLang.label} • Frontend UI Preview (Mock Responses)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="p-1.5 rounded text-secondary-text hover:text-dark-text hover:bg-surface-subtle"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3 bg-background/50">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col max-w-[85%] rounded-md px-3.5 py-2.5 text-body-md ${
                msg.sender === "user"
                  ? "self-end bg-primary text-on-primary"
                  : "self-start bg-surface border border-border text-dark-text"
              }`}
            >
              <p>{msg.text}</p>
              <span
                className={`mt-1 font-body text-[11px] ${
                  msg.sender === "user"
                    ? "text-on-primary/80"
                    : "text-secondary-text"
                }`}
              >
                {msg.timestamp}
              </span>
            </div>
          ))}

          {isThinking && (
            <div className="self-start bg-surface border border-border text-secondary-text rounded-md px-3.5 py-2 text-body-sm">
              AI is drafting a response…
            </div>
          )}
        </div>

        {/* Quick Prompts + Log Complaint */}
        <div className="px-5 py-2.5 border-t border-border bg-surface flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                className="px-2.5 py-1 rounded-full border border-border bg-background hover:border-primary text-dark-text font-body text-body-sm transition-colors duration-state-change cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleLogAsComplaint}
            disabled={complaintLogged}
            className="inline-flex items-center gap-1.5 font-label text-label-sm text-accent-text hover:underline disabled:opacity-60 cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {complaintLogged ? "Added to Recent Complaints" : "Log as Complaint"}
          </button>
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="px-5 py-3.5 border-t border-border bg-surface flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => setVoiceActive((prev) => !prev)}
            aria-label={voiceActive ? "Stop voice input" : "Start voice input"}
            className={`inline-flex items-center justify-center w-9 h-9 rounded border transition-colors duration-state-change cursor-pointer ${
              voiceActive
                ? "border-accent bg-accent-container text-accent-text"
                : "border-border bg-surface text-secondary-text hover:text-dark-text"
            }`}
          >
            {voiceActive ? (
              <Mic className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <MicOff className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              voiceActive
                ? "Simulated voice mode active — type or click a prompt…"
                : "Describe your issue..."
            }
            className="flex-1 px-3.5 py-2 rounded bg-background border border-border text-dark-text placeholder:text-secondary-text font-body text-body-md focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          />

          <Button type="submit" variant="primary" size="md" disabled={!input.trim() || isThinking}>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
