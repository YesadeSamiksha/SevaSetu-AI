"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  HelpCircle,
  Home,
  MessageSquare,
  Mic,
  Package,
  Receipt,
  ReceiptText,
  Truck,
  X,
} from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  fetchCustomerNotifications,
  fetchCustomerTickets,
  fetchSupportedLanguages,
  markCustomerNotificationRead,
  updateCustomerProfile,
  type BackendTicketStatus,
  type CustomerNotification,
  type CustomerProfile,
  type CustomerTicket,
  type LanguageCapability,
} from "@/lib/api/customer";
import { clearAuthToken } from "@/lib/auth-storage";
import { Button } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { CustomerComplaintsTable } from "@/components/customer/CustomerComplaintsTable";
import { CustomerChatModal } from "@/components/customer/CustomerChatModal";
import { RaiseComplaintModal } from "@/components/customer/RaiseComplaintModal";
import { CustomerProfileModal } from "@/components/customer/CustomerProfileModal";
import { useCustomerUiTranslations } from "@/lib/i18n/customer-ui";
import { CUSTOMER_LANGUAGES } from "@/lib/mock-customer-data";
import type {
  ComplaintStatus,
  CustomerComplaint,
  LanguageCode,
  NotificationItem,
  SidebarNavItem,
} from "@/types/dashboard";

export default function CustomerDashboardPage() {
  return (
    <AuthGuard requiredRole="customer">
      {(authUser) => <CustomerDashboardContent initialProfile={authUser} />}
    </AuthGuard>
  );
}

const ACTIVE_CHAT_TICKET_KEY = "sevasetu_active_chat_ticket_id";
const SUPPORTED_LANGUAGES = new Set<LanguageCode>([
  "en",
  "hi",
  "mr",
  "ta",
  "te",
  "bn",
  "kn",
  "ml",
  "gu",
  "pa",
  "od",
]);

function normalizeLanguageCode(lang?: string | null): LanguageCode {
  const base = (lang || "").trim().toLowerCase().split("-")[0] as LanguageCode;
  return SUPPORTED_LANGUAGES.has(base) ? base : "en";
}

const ISO_WITHOUT_TZ_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

function mapTicketStatus(status: BackendTicketStatus): ComplaintStatus {
  switch (status) {
    case "open":
    case "assigned":
    case "in_progress":
      return "In Progress";
    case "pending":
      return "Pending";
    case "resolved":
    case "closed":
      return "Resolved";
  }
}

function formatTicketDate(iso?: string | null): string {
  if (!iso) return "";
  const trimmed = iso.trim();
  if (!trimmed) return "";
  const normalized = ISO_WITHOUT_TZ_RE.test(trimmed)
    ? `${trimmed}Z`
    : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function mapTicketToComplaint(ticket: CustomerTicket): CustomerComplaint {
  const code = ticket.ticket_code.startsWith("#")
    ? ticket.ticket_code
    : `#${ticket.ticket_code}`;
  return {
    id: ticket.id,
    ticketCode: code,
    summary: ticket.title,
    orderId: ticket.order_ref || "—",
    status: mapTicketStatus(ticket.status),
    lastUpdated: formatTicketDate(ticket.updated_at || ticket.created_at),
  };
}

function mapNotificationItem(n: CustomerNotification): NotificationItem {
  return {
    id: n.id,
    message: n.message,
    timestamp: formatTicketDate(n.created_at),
    notificationType: n.notification_type,
    isRead: n.is_read,
  };
}

function CustomerDashboardContent({
  initialProfile,
}: {
  initialProfile: CustomerProfile;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfile>(initialProfile);
  const [activeNavId, setActiveNavId] = useState("home");
  const [language, setLanguage] = useState<LanguageCode>(() =>
    normalizeLanguageCode(initialProfile.preferred_language)
  );
  const [spokenLanguage, setSpokenLanguage] = useState<LanguageCode>(() =>
    normalizeLanguageCode(
      initialProfile.spoken_language || initialProfile.preferred_language
    )
  );
  const [supportedLanguages, setSupportedLanguages] = useState<
    LanguageCapability[]
  >([]);
  const [isSavingLanguage, setIsSavingLanguage] = useState(false);
  const [languageError, setLanguageError] = useState<string | null>(null);
  const [failedLanguage, setFailedLanguage] = useState<LanguageCode | null>(
    null
  );

  const { t, isTranslatingUi, translationNotice } =
    useCustomerUiTranslations(language);

  const [complaints, setComplaints] = useState<CustomerComplaint[]>([]);
  const [totalTickets, setTotalTickets] = useState(0);
  const [isLoadingTickets, setIsLoadingTickets] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [selectedComplaint, setSelectedComplaint] =
    useState<CustomerComplaint | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? window.sessionStorage.getItem(ACTIVE_CHAT_TICKET_KEY)
      : null
  );
  const [chatState, setChatState] = useState<{
    open: boolean;
    topic?: string;
  }>({ open: false });
  const [complaintModalOpen, setComplaintModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<{
    id: string;
    ticketCode: string;
  } | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState<string | null>(
    null
  );
  const markingNotifIdsRef = useRef<Set<string>>(new Set());

  const loadTickets = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!silent) {
        setIsLoadingTickets(true);
        setTicketsError(null);
      }
      try {
        const response = await fetchCustomerTickets({ limit: 20 });
        const mapped = response.items.map(mapTicketToComplaint);
        setComplaints(mapped);
        setTotalTickets(response.total);
        setTicketsError(null);
        setSelectedComplaint((prev) =>
          prev ? mapped.find((item) => item.id === prev.id) ?? null : null
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          router.replace("/login");
          return;
        }
        if (!silent) {
          setTicketsError(
            err instanceof ApiError
              ? err.message
              : "Unable to load your support tickets."
          );
        }
      } finally {
        if (!silent) {
          setIsLoadingTickets(false);
        }
      }
    },
    [router]
  );

  const loadMoreTickets = useCallback(async () => {
    if (isLoadingMore || complaints.length >= totalTickets) return;
    setIsLoadingMore(true);
    try {
      const response = await fetchCustomerTickets({
        skip: complaints.length,
        limit: 20,
      });
      const mapped = response.items.map(mapTicketToComplaint);
      setComplaints((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...mapped.filter((item) => !seen.has(item.id))];
      });
      setTotalTickets(response.total);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      setTicketsError(
        err instanceof ApiError
          ? err.message
          : "Unable to load additional tickets."
      );
    } finally {
      setIsLoadingMore(false);
    }
  }, [complaints.length, isLoadingMore, router, totalTickets]);

  useEffect(() => {
    let cancelled = false;
    fetchSupportedLanguages()
      .then((langs) => {
        if (!cancelled) setSupportedLanguages(langs);
      })
      .catch(() => undefined);

    fetchCustomerTickets({ limit: 20 })
      .then((response) => {
        if (cancelled) return;
        const mapped = response.items.map(mapTicketToComplaint);
        setComplaints(mapped);
        setTotalTickets(response.total);
        setTicketsError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          router.replace("/login");
          return;
        }
        setTicketsError(
          err instanceof ApiError
            ? err.message
            : "Unable to load your support tickets."
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingTickets(false);
        }
      });

    fetchCustomerNotifications()
      .then((items) => {
        if (cancelled) return;
        setNotifications(items.map(mapNotificationItem));
        setNotificationsError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          router.replace("/login");
          return;
        }
        setNotificationsError(
          err instanceof ApiError
            ? err.message
            : "Unable to load notifications."
        );
      })
      .finally(() => {
        if (!cancelled) {
          setNotificationsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleMarkNotificationRead = useCallback(
    async (notificationId: string) => {
      if (markingNotifIdsRef.current.has(notificationId)) return;
      markingNotifIdsRef.current.add(notificationId);
      setNotificationsError(null);
      try {
        const updated = await markCustomerNotificationRead(notificationId);
        const mapped = mapNotificationItem(updated);
        setNotifications((prev) =>
          prev.map((item) => (item.id === notificationId ? mapped : item))
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          router.replace("/login");
          return;
        }
        setNotificationsError(
          err instanceof ApiError
            ? err.message
            : "Unable to mark notification as read."
        );
      } finally {
        markingNotifIdsRef.current.delete(notificationId);
      }
    },
    [router]
  );

  const handleTicketIdChange = (nextId: string | null) => {
    setActiveTicketId(nextId);
    if (typeof window !== "undefined") {
      if (nextId) {
        window.sessionStorage.setItem(ACTIVE_CHAT_TICKET_KEY, nextId);
      } else {
        window.sessionStorage.removeItem(ACTIVE_CHAT_TICKET_KEY);
      }
    }
    if (nextId && !complaints.some((item) => item.id === nextId)) {
      void loadTickets({ silent: true });
    }
  };

  const handleLanguageChange = useCallback(
    async (nextLanguage: LanguageCode) => {
      if (isSavingLanguage || nextLanguage === language) return;
      const previousLanguage = language;
      setLanguage(nextLanguage);
      setIsSavingLanguage(true);
      setLanguageError(null);
      setFailedLanguage(null);

      try {
        const updated = await updateCustomerProfile({
          preferred_language: nextLanguage,
        });
        setProfile((prev) => ({ ...prev, ...updated }));
        setLanguage(normalizeLanguageCode(updated.preferred_language));
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          router.replace("/login");
          return;
        }
        setLanguage(previousLanguage);
        setFailedLanguage(nextLanguage);
        setLanguageError(
          err instanceof ApiError
            ? err.message
            : "Unable to save language preference. Please retry."
        );
      } finally {
        setIsSavingLanguage(false);
      }
    },
    [isSavingLanguage, language, router]
  );

  const handleSpokenLanguageChange = useCallback(
    async (nextSpoken: LanguageCode) => {
      const previousSpoken = spokenLanguage;
      setSpokenLanguage(nextSpoken);
      try {
        const updated = await updateCustomerProfile({
          spoken_language: nextSpoken,
        });
        setProfile((prev) => ({ ...prev, ...updated }));
        setSpokenLanguage(
          normalizeLanguageCode(updated.spoken_language || nextSpoken)
        );
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          router.replace("/login");
          return;
        }
        setSpokenLanguage(previousSpoken);
      }
    },
    [router, spokenLanguage]
  );

  const handleSaveProfile = async (payload: {
    full_name: string;
    preferred_language: LanguageCode;
    spoken_language: LanguageCode;
  }): Promise<string | null> => {
    try {
      const updated = await updateCustomerProfile(payload);
      setProfile((prev) => ({ ...prev, ...updated }));
      setLanguage(normalizeLanguageCode(updated.preferred_language));
      setSpokenLanguage(
        normalizeLanguageCode(
          updated.spoken_language || updated.preferred_language
        )
      );
      return null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return null;
      }
      return err instanceof ApiError
        ? err.message
        : "Unable to update profile.";
    }
  };

  const dashboardUser = {
    initials: getInitials(profile.full_name),
    name: profile.full_name,
    roleLabel: t.portalTitle,
  };

  const inProgressCount = complaints.filter(
    (c) => c.status === "In Progress" || c.status === "Pending"
  ).length;
  const resolvedCount = complaints.filter(
    (c) => c.status === "Resolved"
  ).length;
  const unreadNotifCount = notifications.filter((n) => n.isRead === false).length;

  const navItems: SidebarNavItem[] = [
    { id: "home", label: t.navHome, href: "#top", icon: Home },
    {
      id: "complaints",
      label: t.navComplaints,
      href: "#complaints",
      icon: ReceiptText,
      badge: totalTickets || complaints.length,
      badgeTone: "primary",
    },
    { id: "ai-chat", label: t.navAiChat, href: "#ai-chat", icon: MessageSquare },
    { id: "shortcuts", label: t.navShortcuts, href: "#shortcuts", icon: Package },
    { id: "help", label: t.navSupport, href: "#shortcuts", icon: HelpCircle },
  ];

  const shortcuts = [
    {
      key: "track",
      icon: Truck,
      iconColor: "text-primary",
      title: t.shortcutTrackTitle,
      description: t.shortcutTrackDesc,
    },
    {
      key: "refund",
      icon: CreditCard,
      iconColor: "text-accent-text",
      title: t.shortcutRefundTitle,
      description: t.shortcutRefundDesc,
    },
    {
      key: "invoice",
      icon: Receipt,
      iconColor: "text-primary",
      title: t.shortcutInvoiceTitle,
      description: t.shortcutInvoiceDesc,
    },
    {
      key: "report",
      icon: AlertTriangle,
      iconColor: "text-accent-text",
      title: t.shortcutReportTitle,
      description: t.shortcutReportDesc,
    },
  ];

  const languageOptions =
    supportedLanguages.length > 0
      ? supportedLanguages
          .filter((l) => l.chat && l.translation)
          .map((l) => ({
            code: l.code as LanguageCode,
            label: l.label,
            greeting: "",
          }))
      : CUSTOMER_LANGUAGES;

  const handleComplaintCreated = (ticket: CustomerTicket) => {
    const mapped = mapTicketToComplaint(ticket);
    setComplaints((prev) => [
      mapped,
      ...prev.filter((item) => item.id !== mapped.id),
    ]);
    setTotalTickets((prev) => prev + 1);
    setCreatedBanner({
      id: ticket.id,
      ticketCode: mapped.ticketCode ?? ticket.ticket_code,
    });
    setSelectedComplaint(mapped);
    void loadTickets({ silent: true });
  };

  const handleNavSelect = (id: string) => {
    setActiveNavId(id);
    if (id === "ai-chat") {
      setChatState({ open: true });
    }
  };

  return (
    <DashboardShell
      portalTitle={t.portalTitle}
      navItems={navItems}
      activeNavId={activeNavId}
      onSelectNav={handleNavSelect}
      user={dashboardUser}
      onOpenProfile={() => setProfileModalOpen(true)}
      notifications={notifications}
      notificationsLoading={notificationsLoading}
      notificationsError={notificationsError}
      onMarkNotificationRead={(id) => void handleMarkNotificationRead(id)}
      labels={{
        notificationsTitle: t.notificationsTitle,
        newSuffix: t.newSuffix,
        loadingNotifications: t.loadingNotifications,
        emptyNotifications: t.emptyNotifications,
        unreadLabel: t.unreadLabel,
        markAsRead: t.markAsRead,
        signOut: t.signOut,
        profileLabel: t.profileLabel,
      }}
      headerRight={
        <div className="flex items-center gap-2">
          {(isSavingLanguage || isTranslatingUi) && (
            <span className="font-body text-body-sm text-secondary-text hidden sm:inline">
              {isTranslatingUi ? t.translating : t.saving}
            </span>
          )}
          <LanguageSelector
            value={language}
            options={languageOptions}
            disabled={isSavingLanguage}
            onChange={(code) => void handleLanguageChange(code)}
          />
        </div>
      }
    >
      {languageError && (
        <div
          role="alert"
          className="p-3 rounded-md bg-error-container text-on-error-container border border-border flex items-center justify-between gap-3"
        >
          <p className="font-body text-body-sm">{languageError}</p>
          {failedLanguage && (
            <button
              type="button"
              disabled={isSavingLanguage}
              onClick={() => void handleLanguageChange(failedLanguage)}
              className="px-2.5 py-1 rounded bg-surface border border-border text-dark-text font-label text-label-sm hover:bg-surface-subtle shrink-0 cursor-pointer disabled:opacity-50"
            >
              {t.retry}
            </button>
          )}
        </div>
      )}

      {translationNotice && (
        <div
          role="status"
          className="p-2.5 rounded-md bg-warning-container text-on-warning-container border border-border font-body text-body-sm"
        >
          {translationNotice}
        </div>
      )}

      {/* Welcome Header */}
      <section
        id="top"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="font-headline text-headline-md text-dark-text">
            {t.welcomePrefix} {dashboardUser.name.split(" ")[0]}
          </h1>
          <p className="font-body text-body-md text-secondary-text mt-1">
            {t.welcomeSubtitle}
          </p>
        </div>
      </section>

      {/* Customer Overview KPIs (Real Backend Data) */}
      <section
        aria-label={t.kpiTotal}
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-surface border border-border rounded-md p-4">
          <p className="font-label text-label-md text-secondary-text">
            {t.kpiTotal}
          </p>
          <p className="font-headline text-headline-md text-dark-text tabular-nums mt-1">
            {isLoadingTickets ? "—" : totalTickets}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-md p-4">
          <p className="font-label text-label-md text-secondary-text">
            {t.kpiActive}
          </p>
          <p className="font-headline text-headline-md text-primary tabular-nums mt-1">
            {isLoadingTickets ? "—" : inProgressCount}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-md p-4">
          <p className="font-label text-label-md text-secondary-text">
            {t.kpiResolved}
          </p>
          <p className="font-headline text-headline-md text-accent-text tabular-nums mt-1">
            {isLoadingTickets ? "—" : resolvedCount}
          </p>
        </div>
        <div className="bg-surface border border-border rounded-md p-4">
          <p className="font-label text-label-md text-secondary-text">
            {t.kpiUnread}
          </p>
          <p className="font-headline text-headline-md text-dark-text tabular-nums mt-1">
            {notificationsLoading ? "—" : unreadNotifCount}
          </p>
        </div>
      </section>

      {/* Prominent AI Support Chat Entry */}
      <section
        id="ai-chat"
        className="bg-surface border border-border rounded-md p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="flex flex-col gap-2 max-w-xl">
          <div className="inline-flex items-center gap-2 self-start px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container">
            <span
              className="w-1.5 h-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span className="font-label text-label-sm">{t.aiBadge}</span>
          </div>
          <h2 className="font-headline text-headline-md text-dark-text">
            {t.aiHeading}
          </h2>
          <p className="font-body text-body-md text-secondary-text">
            {t.aiDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => setChatState({ open: true })}
          >
            <MessageSquare className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>{t.startAiChat}</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => setChatState({ open: true })}
          >
            <Mic
              className="h-[18px] w-[18px] text-accent-text"
              aria-hidden="true"
            />
            <span>{t.voiceHelp}</span>
          </Button>
        </div>
      </section>

      {/* Order Support Shortcuts */}
      <section id="shortcuts" className="flex flex-col gap-3">
        <h2 className="font-headline text-headline-sm text-dark-text">
          {t.shortcutsHeading}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {shortcuts.map(({ key, icon: Icon, iconColor, title, description }) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key === "report") {
                  setComplaintModalOpen(true);
                } else {
                  setChatState({ open: true, topic: title });
                }
              }}
              className="text-left bg-surface border border-border rounded-md p-4 flex flex-col gap-2 hover:border-primary transition-colors duration-state-change cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <Icon className={`h-5 w-5 ${iconColor}`} aria-hidden="true" />
                <ArrowRight
                  className="h-[18px] w-[18px] text-secondary-text"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-title text-title-md text-dark-text">
                {title}
              </h3>
              <p className="font-body text-body-sm text-secondary-text">
                {description}
              </p>
            </button>
          ))}
        </div>
      </section>

      {createdBanner && (
        <div
          role="status"
          className="p-3.5 rounded-md bg-success-container text-on-success-container border border-border flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="font-body text-body-sm">
              {t.complaintSubmitted}{" "}
              <span className="font-mono font-semibold">
                {createdBanner.ticketCode}
              </span>{" "}
              (ID: <span className="font-mono">{createdBanner.id}</span>)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreatedBanner(null)}
            aria-label="Dismiss"
            className="p-1 rounded hover:bg-surface/40 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Recent Complaints */}
      <CustomerComplaintsTable
        complaints={complaints}
        totalCount={totalTickets}
        hasMore={complaints.length < totalTickets}
        isLoadingMore={isLoadingMore}
        onLoadMore={() => void loadMoreTickets()}
        selectedComplaintId={selectedComplaint?.id ?? null}
        onSelectComplaint={setSelectedComplaint}
        isLoading={isLoadingTickets}
        errorMessage={ticketsError}
        onRetry={() => void loadTickets()}
        t={t}
      />

      {selectedComplaint && (
        <div className="bg-surface border border-border rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-label text-label-md text-dark-text">
              {t.selectedRequest}{" "}
              {selectedComplaint.ticketCode ?? selectedComplaint.id} (
              {selectedComplaint.orderId})
            </p>
            <p className="font-body text-body-sm text-secondary-text mt-0.5">
              {selectedComplaint.summary} — {t.statusLabel}{" "}
              {selectedComplaint.status}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              handleTicketIdChange(selectedComplaint.id);
              setChatState({
                open: true,
                topic: `Follow up on ${
                  selectedComplaint.ticketCode ?? selectedComplaint.id
                }`,
              });
            }}
          >
            {t.askAiRequest}
          </Button>
        </div>
      )}

      {/* Backend-connected Customer AI Chat Modal */}
      {chatState.open && (
        <CustomerChatModal
          key={chatState.topic ?? "default"}
          open={chatState.open}
          initialTopic={chatState.topic}
          language={language}
          spokenLanguage={spokenLanguage}
          languages={supportedLanguages}
          t={t}
          onLanguageChange={(code) => void handleLanguageChange(code)}
          onSpokenLanguageChange={(code) =>
            void handleSpokenLanguageChange(code)
          }
          ticketId={activeTicketId}
          onTicketIdChange={handleTicketIdChange}
          onClose={() => {
            setChatState({ open: false });
            if (activeNavId === "ai-chat") setActiveNavId("home");
          }}
        />
      )}

      {/* Raise Complaint Modal */}
      <RaiseComplaintModal
        open={complaintModalOpen}
        language={language}
        t={t}
        onClose={() => setComplaintModalOpen(false)}
        onCreated={handleComplaintCreated}
      />

      {/* Customer Profile Modal */}
      {profileModalOpen && (
        <CustomerProfileModal
          open={profileModalOpen}
          profile={profile}
          languages={
            supportedLanguages.length > 0
              ? supportedLanguages
              : languageOptions.map((o) => ({
                  code: o.code,
                  bcp47: `${o.code}-IN`,
                  label: o.label,
                  chat: true,
                  translation: true,
                  stt: true,
                  tts: true,
                }))
          }
          responseLanguage={language}
          spokenLanguage={spokenLanguage}
          t={t}
          onClose={() => setProfileModalOpen(false)}
          onSave={handleSaveProfile}
        />
      )}
    </DashboardShell>
  );
}
