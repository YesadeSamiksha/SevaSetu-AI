"use client";

import { useState } from "react";
import {
  BarChart3,
  LayoutDashboard,
} from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials } from "@/lib/api/auth";
import { ComplaintTrendsChart } from "@/components/admin/ComplaintTrendsChart";
import { TicketCategoryCard } from "@/components/admin/TicketCategoryCard";
import { EmbedWidgetCard } from "@/components/admin/EmbedWidgetCard";
import type { SidebarNavItem } from "@/types/dashboard";

const navItems: SidebarNavItem[] = [
  { id: "overview", label: "Overview", href: "#top", icon: LayoutDashboard },
  { id: "trends", label: "Complaint Trends", href: "#trends", icon: BarChart3 },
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
      notifications={[]}
      headerRight={
        <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded border border-border bg-background font-body text-body-sm text-secondary-text">
          Widget Embed &amp; Overview
        </span>
      }
    >
      <div id="top" className="flex flex-col gap-6">
        <EmbedWidgetCard />

        <div
          id="trends"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          <ComplaintTrendsChart data={[]} />
          <TicketCategoryCard categories={[]} />
        </div>
      </div>
    </DashboardShell>
  );
}
