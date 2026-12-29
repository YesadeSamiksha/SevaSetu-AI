"use client";

import { useEffect, useState } from "react";
import { BarChart3, LayoutDashboard } from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials } from "@/lib/api/auth";
import { ApiError, apiRequest } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth-storage";
import { ComplaintTrendsChart } from "@/components/admin/ComplaintTrendsChart";
import { TicketCategoryCard } from "@/components/admin/TicketCategoryCard";
import { EmbedWidgetCard } from "@/components/admin/EmbedWidgetCard";
import type {
  ComplaintTrendPoint,
  SidebarNavItem,
  TicketCategoryShare,
} from "@/types/dashboard";

const navItems: SidebarNavItem[] = [
  { id: "overview", label: "Overview", href: "#top", icon: LayoutDashboard },
  { id: "trends", label: "Complaint Trends", href: "#trends", icon: BarChart3 },
];

const CATEGORY_BAR_CLASSES = [
  "bg-primary",
  "bg-accent",
  "bg-warning",
  "bg-error",
  "bg-border-strong",
];

interface AdminTrendsApiResponse {
  granularity: "daily" | "weekly";
  items: Array<{ period: string; count: number }>;
}

interface AdminCategoriesApiResponse {
  total: number;
  items: Array<{ category: string; count: number; percentage: number }>;
}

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
  const [trendData, setTrendData] = useState<ComplaintTrendPoint[]>([]);
  const [categories, setCategories] = useState<TicketCategoryShare[]>([]);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = getAuthToken();
    const headers: HeadersInit = token
      ? { Authorization: `Bearer ${token}` }
      : {};

    Promise.all([
      apiRequest<AdminTrendsApiResponse>(
        "/api/v1/admin/analytics/trends?granularity=daily",
        { method: "GET", headers }
      ),
      apiRequest<AdminCategoriesApiResponse>(
        "/api/v1/admin/analytics/categories",
        { method: "GET", headers }
      ),
    ])
      .then(([trendsRes, catsRes]) => {
        if (cancelled) return;
        const mappedTrends: ComplaintTrendPoint[] = (trendsRes.items ?? []).map(
          (row, idx) => ({
            day: row.period.slice(-5),
            totalCount: row.count,
            aiResolvedCount: 0,
            totalHeight: row.count,
            aiHeight: 0,
            xTotal: idx * 40,
            xAi: idx * 40 + 16,
            xLabel: idx * 40 + 8,
          })
        );
        const mappedCategories: TicketCategoryShare[] = (
          catsRes.items ?? []
        ).map((item, idx) => ({
          label: item.category.replace(/_/g, " "),
          percentage: Math.round(item.percentage),
          barClass: CATEGORY_BAR_CLASSES[idx % CATEGORY_BAR_CLASSES.length],
        }));
        setTrendData(mappedTrends);
        setCategories(mappedCategories);
        setAnalyticsError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setAnalyticsError(
          err instanceof ApiError
            ? err.message
            : "Live analytics are temporarily unavailable."
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingAnalytics(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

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
          <ComplaintTrendsChart
            data={trendData}
            isLoading={isLoadingAnalytics}
            errorMessage={analyticsError}
          />
          <TicketCategoryCard
            categories={categories}
            isLoading={isLoadingAnalytics}
            errorMessage={analyticsError}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
