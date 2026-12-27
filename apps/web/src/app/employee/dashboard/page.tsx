"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  History,
  Inbox,
  Sparkles,
} from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials, type AuthUser } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type {
  BackendTicketStatus,
  CustomerNotification,
  CustomerTicket,
} from "@/lib/api/customer";
import {
  createEmployeeInternalNote,
  fetchEmployeeActivity,
  fetchEmployeeDashboardSummary,
  fetchEmployeeNotifications,
  fetchEmployeeTicketAiContext,
  fetchEmployeeTickets,
  markEmployeeNotificationRead,
  sendEmployeeReply,
  updateEmployeeProfile,
  updateEmployeeTicketStatus,
  type EmployeeAiContextResponse,
  type EmployeeAuditLog,
  type EmployeeDashboardSummary,
  type EmployeeProfileUpdatePayload,
} from "@/lib/api/employee";
import { clearAuthToken } from "@/lib/auth-storage";
import { EmployeeSummaryCards } from "@/components/employee/EmployeeSummaryCards";
import {
  EmployeeTicketQueue,
  formatSlaCountdown,
} from "@/components/employee/EmployeeTicketQueue";
import { EmployeeRecentActivity } from "@/components/employee/EmployeeRecentActivity";
import { EmployeeAiCopilotPanel } from "@/components/employee/EmployeeAiCopilotPanel";
import { EmployeeProfileModal } from "@/components/employee/EmployeeProfileModal";
import type { NotificationItem, SidebarNavItem } from "@/types/dashboard";

function mapEmployeeNotification(n: CustomerNotification): NotificationItem {
  const d = new Date(n.created_at);
  const timestamp = Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
  return {
    id: n.id,
    message: n.message,
    timestamp,
    notificationType: n.notification_type,
    isRead: n.is_read,
  };
}

export default function EmployeeDashboardPage() {
  return (
    <AuthGuard requiredRole="employee">
      {(authUser) => <EmployeeDashboardContent initialProfile={authUser} />}
    </AuthGuard>
  );
}

function EmployeeDashboardContent({
  initialProfile,
}: {
  initialProfile: AuthUser;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<AuthUser>(initialProfile);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [activeNavId, setActiveNavId] = useState("assigned");
  const [summary, setSummary] = useState<EmployeeDashboardSummary | null>(null);
  const [tickets, setTickets] = useState<CustomerTicket[]>([]);
  const [activity, setActivity] = useState<EmployeeAuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"pending" | "resolved">("pending");
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketContext, setTicketContext] =
    useState<EmployeeAiContextResponse | null>(null);
  const [isLoadingContext, setIsLoadingContext] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState<string | null>(
    null
  );
  const markingNotifIdsRef = useRef<Set<string>>(new Set());

  const handleAuthOrError = useCallback(
    (err: unknown, fallback: string): string | null => {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return null;
      }
      return err instanceof ApiError ? err.message : fallback;
    },
    [router]
  );

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [sumRes, tickRes, actRes] = await Promise.all([
        fetchEmployeeDashboardSummary(),
        fetchEmployeeTickets({ limit: 50 }),
        fetchEmployeeActivity(20),
      ]);
      setSummary(sumRes);
      setTickets(tickRes.items);
      setActivity(actRes);
      setSelectedTicketId((prev) =>
        prev && tickRes.items.some((t) => t.id === prev)
          ? prev
          : tickRes.items[0]?.id ?? null
      );
    } catch (err) {
      const msg = handleAuthOrError(err, "Unable to load employee workspace.");
      if (msg) setLoadError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [handleAuthOrError]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchEmployeeDashboardSummary(),
      fetchEmployeeTickets({ limit: 50 }),
      fetchEmployeeActivity(20),
      fetchEmployeeNotifications(),
    ])
      .then(([sumRes, tickRes, actRes, notifRes]) => {
        if (cancelled) return;
        setSummary(sumRes);
        setTickets(tickRes.items);
        setActivity(actRes);
        setNotifications(notifRes.map(mapEmployeeNotification));
        setNotificationsError(null);
        setSelectedTicketId(tickRes.items[0]?.id ?? null);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = handleAuthOrError(err, "Unable to load employee workspace.");
        if (msg) {
          setLoadError(msg);
          setNotificationsError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
          setNotificationsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [handleAuthOrError]);

  useEffect(() => {
    if (!selectedTicketId) {
      return;
    }
    let cancelled = false;
    fetchEmployeeTicketAiContext(selectedTicketId, false)
      .then((ctx) => {
        if (!cancelled) {
          setTicketContext(ctx);
          setActionError(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = handleAuthOrError(err, "Unable to load ticket context.");
        if (msg) setActionError(msg);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingContext(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTicketId, handleAuthOrError]);

  const selectedTicket =
    tickets.find((t) => t.id === selectedTicketId) ?? null;

  const activeCount = summary
    ? summary.open_count + summary.in_progress_count + summary.pending_count
    : tickets.filter((t) => t.status !== "resolved" && t.status !== "closed")
        .length;
  const resolvedCount = summary
    ? summary.resolved_count
    : tickets.filter((t) => t.status === "resolved" || t.status === "closed")
        .length;
  const urgentCount = summary ? summary.urgent_count : 0;
  const totalAssigned = summary ? summary.total_assigned : tickets.length;

  const nextActiveTicket = tickets.find(
    (t) => t.status !== "resolved" && t.status !== "closed"
  );
  const nextSla = nextActiveTicket
    ? formatSlaCountdown(nextActiveTicket.sla_deadline)
    : { label: "None", urgent: false };

  const navItems: SidebarNavItem[] = [
    {
      id: "assigned",
      label: "Assigned Tickets",
      href: "#queue",
      icon: Inbox,
      badge: activeCount,
      badgeTone: "primary",
    },
    {
      id: "pending",
      label: "Active Queue",
      href: "#queue",
      icon: Clock,
      badge: activeCount,
      badgeTone: "neutral",
    },
    {
      id: "resolved",
      label: "Resolved",
      href: "#queue",
      icon: CheckCircle2,
      badge: resolvedCount,
      badgeTone: "neutral",
    },
    { id: "copilot", label: "AI Copilot", href: "#ai-panel", icon: Sparkles },
    { id: "activity", label: "Recent Activity", href: "#activity", icon: History },
  ];

  const handleUpdateStatus = async (
    ticketId: string,
    nextStatus: BackendTicketStatus
  ) => {
    setIsUpdatingStatus(true);
    setActionError(null);
    try {
      await updateEmployeeTicketStatus(ticketId, nextStatus);
      await refreshAll();
      const ctx = await fetchEmployeeTicketAiContext(ticketId, false);
      setTicketContext(ctx);
    } catch (err) {
      const msg = handleAuthOrError(err, "Unable to update ticket status.");
      if (msg) setActionError(msg);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAddInternalNote = async (
    ticketId: string,
    noteText: string
  ): Promise<boolean> => {
    setIsAddingNote(true);
    setActionError(null);
    try {
      await createEmployeeInternalNote(ticketId, noteText);
      const [ctx, actRes] = await Promise.all([
        fetchEmployeeTicketAiContext(ticketId, false),
        fetchEmployeeActivity(20),
      ]);
      setTicketContext(ctx);
      setActivity(actRes);
      return true;
    } catch (err) {
      const msg = handleAuthOrError(err, "Unable to save internal note.");
      if (msg) setActionError(msg);
      return false;
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleSendReply = async (
    ticketId: string,
    replyText: string
  ): Promise<boolean> => {
    setIsSendingReply(true);
    setActionError(null);
    try {
      await sendEmployeeReply(ticketId, replyText, true);
      const [ctx, actRes] = await Promise.all([
        fetchEmployeeTicketAiContext(ticketId, false),
        fetchEmployeeActivity(20),
      ]);
      setTicketContext(ctx);
      setActivity(actRes);
      return true;
    } catch (err) {
      const msg = handleAuthOrError(err, "Unable to send reply.");
      if (msg) setActionError(msg);
      return false;
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleMarkNotificationRead = useCallback(
    async (notificationId: string) => {
      if (markingNotifIdsRef.current.has(notificationId)) return;
      markingNotifIdsRef.current.add(notificationId);
      try {
        const updated = await markEmployeeNotificationRead(notificationId);
        const mapped = mapEmployeeNotification(updated);
        setNotifications((prev) =>
          prev.map((item) => (item.id === notificationId ? mapped : item))
        );
      } catch (err) {
        const msg = handleAuthOrError(
          err,
          "Unable to mark notification as read."
        );
        if (msg) setNotificationsError(msg);
      } finally {
        markingNotifIdsRef.current.delete(notificationId);
      }
    },
    [handleAuthOrError]
  );

  const handleSaveProfile = async (
    payload: EmployeeProfileUpdatePayload
  ): Promise<string | null> => {
    try {
      const updated = await updateEmployeeProfile(payload);
      setProfile((prev) => ({ ...prev, ...updated }));
      return null;
    } catch (err) {
      return (
        handleAuthOrError(err, "Unable to update employee profile.") ?? null
      );
    }
  };

  const dashboardUser = {
    initials: getInitials(profile.full_name),
    name: profile.full_name,
    roleLabel: "Support Specialist",
  };

  const handleGenerateAiSuggestion = async (ticketId: string) => {
    setIsGeneratingAi(true);
    setActionError(null);
    try {
      const ctx = await fetchEmployeeTicketAiContext(ticketId, true);
      setTicketContext(ctx);
    } catch (err) {
      const msg = handleAuthOrError(
        err,
        "Unable to generate AI copilot suggestion."
      );
      if (msg) setActionError(msg);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  return (
    <DashboardShell
      portalTitle="Employee Workspace"
      navItems={navItems}
      activeNavId={activeNavId}
      onSelectNav={(id) => {
        setActiveNavId(id);
        if (id === "pending") setActiveTab("pending");
        if (id === "resolved") setActiveTab("resolved");
      }}
      user={dashboardUser}
      onOpenProfile={() => setProfileModalOpen(true)}
      notifications={notifications}
      notificationsLoading={notificationsLoading}
      notificationsError={notificationsError}
      onMarkNotificationRead={(id) => void handleMarkNotificationRead(id)}
      headerRight={
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-background border border-border font-label text-label-sm text-secondary-text">
          <span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true" />
          Live Queue
        </span>
      }
    >
      <EmployeeSummaryCards
        pendingCount={activeCount}
        resolvedCount={resolvedCount}
        urgentCount={urgentCount}
        totalAssigned={totalAssigned}
        nextSlaTimer={nextSla.label}
        nextSlaTicketCode={nextActiveTicket?.ticket_code ?? "—"}
      />

      <div id="queue" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 flex flex-col gap-6">
          <EmployeeTicketQueue
            tickets={tickets}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            pendingCountLabel={activeCount}
            resolvedCountLabel={resolvedCount}
            selectedTicketId={selectedTicketId}
            onSelectTicket={(ticket) => {
              setIsLoadingContext(true);
              setActionError(null);
              setSelectedTicketId(ticket.id);
            }}
            isLoading={isLoading}
            errorMessage={loadError}
            onRetry={() => void refreshAll()}
          />
          <EmployeeRecentActivity items={activity} isLoading={isLoading} />
        </div>

        <EmployeeAiCopilotPanel
          key={selectedTicket?.id ?? "none"}
          ticket={selectedTicket}
          context={selectedTicketId ? ticketContext : null}
          isLoadingContext={
            isLoadingContext ||
            Boolean(
              selectedTicketId &&
                ticketContext?.ticket.id !== selectedTicketId &&
                !actionError
            )
          }
          isGeneratingAi={isGeneratingAi}
          isUpdatingStatus={isUpdatingStatus}
          isAddingNote={isAddingNote}
          isSendingReply={isSendingReply}
          actionError={actionError}
          onGenerateAiSuggestion={(id) => void handleGenerateAiSuggestion(id)}
          onUpdateStatus={(id, status) => void handleUpdateStatus(id, status)}
          onAddInternalNote={handleAddInternalNote}
          onSendReply={handleSendReply}
        />
      </div>

      {profileModalOpen && (
        <EmployeeProfileModal
          open={profileModalOpen}
          profile={profile}
          onClose={() => setProfileModalOpen(false)}
          onSave={handleSaveProfile}
        />
      )}
    </DashboardShell>
  );
}
