"use client";

import { useEffect, useState } from "react";
import { translateCustomerUi } from "@/lib/api/customer";
import type { LanguageCode } from "@/types/dashboard";

export const CUSTOMER_UI_EN = {
  portalTitle: "Customer Portal",
  notificationsTitle: "Notifications",
  newSuffix: "new",
  loadingNotifications: "Loading notifications…",
  emptyNotifications: "No notifications yet.",
  unreadLabel: "Unread",
  markAsRead: "Mark as read",
  signOut: "Sign out",
  profileLabel: "Profile",
  navHome: "Home",
  navComplaints: "My Complaints",
  navAiChat: "AI Support Chat",
  navShortcuts: "Orders & Billing",
  navSupport: "Support Options",
  welcomePrefix: "Welcome back,",
  welcomeSubtitle:
    "Get instant answers from our multilingual AI assistant or track your active support requests.",
  kpiTotal: "Total Complaints",
  kpiActive: "Active / Pending",
  kpiResolved: "Resolved",
  kpiUnread: "Unread Alerts",
  aiBadge: "24/7 Multilingual AI Assistant",
  aiHeading: "Need help with an order or complaint?",
  aiDescription:
    "Describe your issue by text or voice in your preferred language. Most billing and delivery questions are resolved quickly.",
  startAiChat: "Start AI Support Chat",
  voiceHelp: "Voice Help",
  shortcutsHeading: "Order Support Shortcuts",
  shortcutTrackTitle: "Track Delivery",
  shortcutTrackDesc: "Check live status for active orders",
  shortcutRefundTitle: "Request Refund",
  shortcutRefundDesc: "Return items or dispute charges",
  shortcutInvoiceTitle: "Download Invoice",
  shortcutInvoiceDesc: "Get tax receipts and billing PDFs",
  shortcutReportTitle: "Report an Issue",
  shortcutReportDesc: "File a new product or service complaint",
  recentComplaints: "Recent Complaints",
  searchPlaceholder: "Search ticket or order…",
  filterAll: "All",
  filterInProgress: "In Progress",
  filterPending: "Pending",
  filterResolved: "Resolved",
  viewAllRequests: "View all requests",
  colRequestId: "Request ID",
  colSummary: "Complaint Summary",
  colOrder: "Order",
  colStatus: "Status",
  colLastUpdated: "Last Updated",
  loadingComplaints: "Loading your complaints…",
  loadingComplaintsSub: "Fetching your latest support tickets.",
  errorComplaints: "Unable to load complaints",
  retry: "Retry",
  emptyComplaints: "No support complaints yet",
  emptyComplaintsSub:
    "Start an AI support chat above whenever you need help with an order or billing question.",
  emptyFilter: "No complaints match your current filter",
  loadMore: "Load more complaints",
  loadingMore: "Loading more…",
  selectedRequest: "Selected Request:",
  askAiRequest: "Ask AI about this request",
  statusLabel: "Status:",
  reportIssueTitle: "Report an Issue",
  reportIssueSubtitle: "Submit a support ticket directly to our team",
  complaintTitleLabel: "Complaint Title",
  categoryLabel: "Category",
  orderRefLabel: "Order Reference (optional)",
  descriptionLabel: "Description",
  cancel: "Cancel",
  submitComplaint: "Submit Complaint",
  submitting: "Submitting…",
  catGeneral: "General Support",
  catDelivery: "Delivery & Shipping",
  catBilling: "Billing & Invoice",
  catRefund: "Refund & Return",
  catTechnical: "Technical Issue",
  catAccount: "Account & Profile",
  errTitleLen: "Complaint title must be between 3 and 200 characters.",
  errDescLen: "Description must be between 5 and 5000 characters.",
  errOrderLen: "Order reference must be 64 characters or fewer.",
  chatTitle: "Seva Setu AI Assistant",
  chatEmptyTitle: "Start a conversation",
  chatEmptySub:
    "Ask about your complaints, orders, or billing in your preferred language.",
  chatThinking: "Seva Setu AI is thinking…",
  chatPlaceholder:
    "Type your message… (Enter to send, Shift+Enter for newline)",
  send: "Send",
  newChat: "New",
  responseLangLabel: "Reply",
  spokenLangLabel: "Input",
  listen: "Listen",
  playing: "Playing…",
  supportSpecialist: "Support Specialist",
  quickPrompt1: "Check my order or complaint status",
  quickPrompt2: "I was charged twice on my invoice",
  quickPrompt3: "Escalate my request to support",
  profileTitle: "Customer Profile",
  fullNameLabel: "Full Name",
  responseLanguageLabel: "Preferred Response Language",
  spokenLanguageLabel: "Preferred Spoken / Input Language",
  saveProfile: "Save Profile",
  saving: "Saving…",
  translating: "Translating…",
  complaintSubmitted: "Complaint submitted:",
  errNameLen: "Name must be at least 2 characters.",
  chatSubtitle: "Sarvam AI Multilingual Assistant",
  sendingLabel: "Sending…",
  savedRetryLabel: "Saved • Retry AI",
  voiceUnsupported:
    "Voice recording is not supported in this browser. Please type your message.",
  micDenied:
    "Microphone access was denied or unavailable. Please allow microphone permission.",
  sttUnsupportedPrefix: "Voice input (STT) is not supported for",
} as const;

export type CustomerUiDictionary = Record<keyof typeof CUSTOMER_UI_EN, string>;

const UI_CACHE_VERSION = "v1";
const memoryCache = new Map<string, Partial<CustomerUiDictionary>>();
const inFlightTranslations = new Map<
  string,
  Promise<Partial<CustomerUiDictionary>>
>();

function storageKeyFor(lang: string): string {
  return `sevasetu_ui_i18n_${UI_CACHE_VERSION}_${lang}`;
}

function readStorageCache(lang: string): Partial<CustomerUiDictionary> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKeyFor(lang));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Partial<CustomerUiDictionary>)
      : null;
  } catch {
    return null;
  }
}

function writeStorageCache(
  lang: string,
  dict: Partial<CustomerUiDictionary>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKeyFor(lang), JSON.stringify(dict));
  } catch {
    // Ignore storage quota errors
  }
}

function getMissingKeys(
  cached: Partial<CustomerUiDictionary> | null
): Partial<CustomerUiDictionary> {
  const missing: Partial<CustomerUiDictionary> = {};
  for (const key of Object.keys(CUSTOMER_UI_EN) as Array<
    keyof CustomerUiDictionary
  >) {
    if (!cached || !cached[key]) {
      missing[key] = CUSTOMER_UI_EN[key];
    }
  }
  return missing;
}

export function useCustomerUiTranslations(language: LanguageCode): {
  t: CustomerUiDictionary;
  isTranslatingUi: boolean;
  translationNotice: string | null;
} {
  const [dict, setDict] = useState<CustomerUiDictionary>(CUSTOMER_UI_EN);
  const [translatingLang, setTranslatingLang] = useState<string | null>(null);
  const [translationNotice, setTranslationNotice] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (language === "en") {
      return;
    }

    const cached = memoryCache.get(language) ?? readStorageCache(language);
    if (cached) {
      memoryCache.set(language, cached);
    }

    const missing = getMissingKeys(cached);
    if (Object.keys(missing).length === 0 && cached) {
      return;
    }

    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (!cancelled) {
          setTranslatingLang(language);
          setTranslationNotice(null);
        }
        let req = inFlightTranslations.get(language);
        if (!req) {
          req = translateCustomerUi(language, missing as Record<string, string>)
            .then((res) => {
              const updated: Partial<CustomerUiDictionary> = {
                ...(cached ?? {}),
                ...res.translations,
              };
              if (!res.partial_failure) {
                memoryCache.set(language, updated);
                writeStorageCache(language, updated);
              }
              return updated;
            })
            .finally(() => {
              inFlightTranslations.delete(language);
            });
          inFlightTranslations.set(language, req);
        }
        return req;
      })
      .then((updated) => {
        if (cancelled) return;
        const merged: CustomerUiDictionary = {
          ...CUSTOMER_UI_EN,
          ...updated,
        };
        setDict(merged);
      })
      .catch(() => {
        if (cancelled) return;
        setDict({ ...CUSTOMER_UI_EN, ...(cached ?? {}) });
        setTranslationNotice(
          "Interface translation is temporarily unavailable; displaying English."
        );
      })
      .finally(() => {
        if (!cancelled) setTranslatingLang(null);
      });

    return () => {
      cancelled = true;
    };
  }, [language]);

  const cachedPartial =
    language === "en"
      ? null
      : memoryCache.get(language) ?? readStorageCache(language);
  const activeDict: CustomerUiDictionary =
    language === "en"
      ? CUSTOMER_UI_EN
      : cachedPartial
        ? { ...CUSTOMER_UI_EN, ...cachedPartial }
        : dict;

  return {
    t: activeDict,
    isTranslatingUi: translatingLang === language,
    translationNotice: language === "en" ? null : translationNotice,
  };
}
