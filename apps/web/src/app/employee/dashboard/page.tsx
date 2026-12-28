"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  History,
  Inbox,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials } from "@/lib/api/auth";
import { EmployeeSummaryCards } from "@/components/employee/EmployeeSummaryCards";
import { EmployeeTicketQueue } from "@/components/employee/EmployeeTicketQueue";
import { EmployeeRecentActivity } from "@/components/employee/EmployeeRecentActivity";
import { EmployeeAiCopilotPanel } from "@/components/employee/EmployeeAiCopilotPanel";
import { LiveQueuePanel } from "@/components/employee/LiveQueuePanel";
import {
  EMPLOYEE_NOTIFICATIONS,
  INITIAL_EMPLOYEE_ACTIVITY,
  INITIAL_EMPLOYEE_TICKETS,
} from "@/lib/mock-employee-data";
import type {
  EmployeeActivityItem,
  EmployeeTicket,
  SidebarNavItem,
} from "@/types/dashboard";

export default function EmployeeDashboardPage() {
  return (
    <AuthGuard requiredRole="employee">
      {(authUser) => (
        <EmployeeDashboardContent
          user={{
            initials: getInitials(authUser.full_name),
            name: authUser.full_name,
            roleLabel: "Support Specialist",
          }}
        />
      )}
    </AuthGuard>
  );
}

function EmployeeDashboardContent({
  user,
}: {
  user: { initials: string; name: string; roleLabel: string };
}) {
  const [activeNavId, setActiveNavId] = useState("assigned");
  const [tickets, setTickets] = useState<EmployeeTicket[]>(
    INITIAL_EMPLOYEE_TICKETS
  );
  const [activity, setActivity] = useState<EmployeeActivityItem[]>(
    INITIAL_EMPLOYEE_ACTIVITY
  );
  const [activeTab, setActiveTab] = useState<"pending" | "resolved">("pending");
  const [selectedTicketId, setSelectedTicketId] = useState<string>(
    INITIAL_EMPLOYEE_TICKETS[0].id
  );

  const selectedTicket =
    tickets.find((t) => t.id === selectedTicketId) ?? tickets[0];

  const resolvedDelta =
    tickets.filter((t) => t.status === "Resolved").length -
    INITIAL_EMPLOYEE_TICKETS.filter((t) => t.status === "Resolved").length;

  const pendingCount = 14 - resolvedDelta;
  const resolvedCount = 23 + resolvedDelta;

  const navItems: SidebarNavItem[] = [
    {
      id: "assigned",
      label: "Assigned Tickets",
      href: "#queue",
      icon: Inbox,
      badge: pendingCount,
      badgeTone: "primary",
    },
    {
      id: "pending",
      label: "Pending Queue",
      href: "#queue",
      icon: Clock,
      badge: Math.max(0, 9 - resolvedDelta),
      badgeTone: "neutral",
    },
    {
      id: "resolved",
      label: "Resolved Today",
      href: "#queue",
      icon: CheckCircle2,
      badge: resolvedCount,
      badgeTone: "neutral",
    },
    { id: "copilot", label: "AI Copilot", href: "#ai-panel", icon: Sparkles },
    { id: "activity", label: "Recent Activity", href: "#activity", icon: History },
  ];

  const handleApplyResolution = (ticketId: string, editedReply: string) => {
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? { ...t, status: "Resolved", slaTimer: "Met", draftReply: editedReply }
          : t
      )
    );
    const newActivity: EmployeeActivityItem = {
      id: `act-${activity.length + 1}`,
      type: "resolved",
      ticketId,
      description: "resolved using AI-assisted reply.",
      actor: `By ${user.name}`,
      timestamp: "Just now",
    };
    setActivity((prev) => [newActivity, ...prev]);
    toast.success(`Resolution applied to ${ticketId}`);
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
      user={user}
      notifications={EMPLOYEE_NOTIFICATIONS}
      headerRight={
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
          <span
            className="w-1.5 h-1.5 rounded-full bg-accent"
            aria-hidden="true"
          />
          <span>Online • Billing &amp; Logistics</span>
        </span>
      }
    >
      <LiveQueuePanel />

      <EmployeeSummaryCards
        pendingCount={pendingCount}
        resolvedCount={resolvedCount}
        nextSlaTimer={
          selectedTicket.status === "Resolved" ? "Met" : selectedTicket.slaTimer
        }
        nextSlaTicketId={selectedTicket.id}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section id="queue" className="xl:col-span-7 flex flex-col gap-4">
          <EmployeeTicketQueue
            tickets={tickets}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            pendingCountLabel={pendingCount}
            resolvedCountLabel={resolvedCount}
            selectedTicketId={selectedTicket.id}
            onSelectTicket={(ticket) => setSelectedTicketId(ticket.id)}
          />
          <EmployeeRecentActivity items={activity} />
        </section>

        <EmployeeAiCopilotPanel
          key={selectedTicket.id}
          ticket={selectedTicket}
          onApplyResolution={handleApplyResolution}
        />
      </div>
    </DashboardShell>
  );
}
