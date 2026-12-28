"use client";

import { useState } from "react";
import {
  BarChart3,
  History,
  LayoutDashboard,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials } from "@/lib/api/auth";
import { AdminKpiGrid } from "@/components/admin/AdminKpiGrid";
import { ComplaintTrendsChart } from "@/components/admin/ComplaintTrendsChart";
import { TicketCategoryCard } from "@/components/admin/TicketCategoryCard";
import { EmployeeWorkloadTable } from "@/components/admin/EmployeeWorkloadTable";
import { AdminRecentActivity } from "@/components/admin/AdminRecentActivity";
import { EmbedWidgetCard } from "@/components/admin/EmbedWidgetCard";
import {
  ADMIN_ACTIVITY,
  ADMIN_KPIS,
  ADMIN_NOTIFICATIONS,
  COMPLAINT_TRENDS,
  EMPLOYEE_WORKLOAD,
  TICKET_CATEGORIES,
} from "@/lib/mock-admin-data";
import type { SidebarNavItem } from "@/types/dashboard";

const navItems: SidebarNavItem[] = [
  { id: "overview", label: "Overview", href: "#top", icon: LayoutDashboard },
  { id: "trends", label: "Complaint Trends", href: "#trends", icon: BarChart3 },
  { id: "workload", label: "Employee Workload", href: "#workload", icon: Users },
  { id: "activity", label: "Audit & Activity", href: "#activity", icon: History },
  { id: "policies", label: "SLA Policies", href: "#trends", icon: SlidersHorizontal },
];

export default function AdminDashboardPage() {
  return (
    <AuthGuard requiredRole="admin">
      {(authUser) => (
        <AdminDashboardContent
          user={{
            initials: getInitials(authUser.full_name),
            name: authUser.full_name,
            roleLabel: "Administrator",
          }}
        />
      )}
    </AuthGuard>
  );
}

function AdminDashboardContent({
  user,
}: {
  user: { initials: string; name: string; roleLabel: string };
}) {
  const [activeNavId, setActiveNavId] = useState("overview");

  return (
    <DashboardShell
      portalTitle="Admin Command Center"
      navItems={navItems}
      activeNavId={activeNavId}
      onSelectNav={setActiveNavId}
      user={user}
      notifications={ADMIN_NOTIFICATIONS}
      headerRight={
        <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded border border-border bg-background font-body text-body-sm text-secondary-text">
          Sample Operational Data • Last 30 Days
        </span>
      }
    >
      <div id="top" className="flex flex-col gap-6">
        <AdminKpiGrid kpis={ADMIN_KPIS} />

        <EmbedWidgetCard />

        <div
          id="trends"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          <ComplaintTrendsChart data={COMPLAINT_TRENDS} />
          <TicketCategoryCard categories={TICKET_CATEGORIES} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <EmployeeWorkloadTable rows={EMPLOYEE_WORKLOAD} />
          <AdminRecentActivity items={ADMIN_ACTIVITY} />
        </div>
      </div>
    </DashboardShell>
  );
}
