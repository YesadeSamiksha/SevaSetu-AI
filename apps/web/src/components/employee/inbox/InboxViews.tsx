"use client";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Inbox,
  RefreshCw,
  Timer,
} from "lucide-react";
import { motion } from "motion/react";
import type {
  EmployeeAuditLog,
  EmployeeDashboardSummary,
} from "@/lib/api/employee";
import { formatShortTime } from "@/components/employee/inbox/inbox-utils";

interface MetricsViewProps {
  summary: EmployeeDashboardSummary | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function MetricsView({
  summary,
  isLoading,
  error,
  onRefresh,
}: MetricsViewProps) {
  const cards = [
    {
      label: "Total Assigned",
      value: summary?.total_assigned ?? 0,
      icon: Inbox,
      tone: "text-primary bg-primary-container",
    },
    {
      label: "Open Queue",
      value: summary?.open_count ?? 0,
      icon: Activity,
      tone: "text-primary bg-info-container",
    },
    {
      label: "In Progress",
      value: summary?.in_progress_count ?? 0,
      icon: Clock,
      tone: "text-warning bg-warning-container",
    },
    {
      label: "Pending Customer",
      value: summary?.pending_count ?? 0,
      icon: Timer,
      tone: "text-secondary-text bg-surface-subtle",
    },
    {
      label: "Urgent SLA",
      value: summary?.urgent_count ?? 0,
      icon: AlertTriangle,
      tone: "text-error bg-error-container",
    },
    {
      label: "Resolved",
      value: summary?.resolved_count ?? 0,
      icon: CheckCircle2,
      tone: "text-accent-text bg-accent-container",
    },
  ];

  const totalForRatio = Math.max(
    1,
    (summary?.open_count ?? 0) +
      (summary?.in_progress_count ?? 0) +
      (summary?.pending_count ?? 0) +
      (summary?.resolved_count ?? 0)
  );
  const resolvedPct = Math.round(
    ((summary?.resolved_count ?? 0) / totalForRatio) * 100
  );

  return (
    <div className="flex-1 overflow-y-auto bg-background p-5 sm:p-6">
      <div className="max-w-5xl mx-auto flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-md text-dark-text">
              Workspace Metrics
            </h1>
            <p className="font-body text-body-sm text-secondary-text">
              Live ticket distribution and SLA performance from your queues.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border bg-surface hover:border-primary font-label text-label-md text-dark-text cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded border border-error/25 bg-error-container text-on-error-container font-body text-body-sm flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="px-2.5 py-1 rounded bg-surface border border-border font-label text-[11px] text-dark-text cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.04 }}
                className="bg-surface border border-border rounded-md p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-label text-[12px] text-secondary-text">
                    {card.label}
                  </p>
                  {isLoading && !summary ? (
                    <div className="mt-2 h-8 w-16 rounded skeleton-shimmer" />
                  ) : (
                    <p className="mt-1 font-headline text-headline-lg text-dark-text tabular-nums">
                      {card.value}
                    </p>
                  )}
                </div>
                <span
                  className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${card.tone}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </motion.div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface border border-border rounded-md p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-dark-text">
                Average Resolution Time
              </h2>
              <span className="font-mono text-mono-sm text-primary tabular-nums">
                {summary?.avg_resolution_minutes != null
                  ? `${Math.round(summary.avg_resolution_minutes)} min`
                  : "—"}
              </span>
            </div>
            <p className="font-body text-body-sm text-secondary-text">
              Mean elapsed time from ticket creation to resolution across your
              resolved conversations.
            </p>
          </div>

          <div className="bg-surface border border-border rounded-md p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-dark-text">
                Resolution Ratio
              </h2>
              <span className="font-mono text-mono-sm text-accent-text tabular-nums">
                {resolvedPct}%
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${resolvedPct}%` }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="h-full rounded-full bg-accent"
              />
            </div>
            <p className="font-body text-body-sm text-secondary-text">
              Share of assigned tickets currently marked as resolved or closed.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ActivityViewProps {
  items: EmployeeAuditLog[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function ActivityView({
  items,
  isLoading,
  error,
  onRefresh,
}: ActivityViewProps) {
  return (
    <div className="flex-1 overflow-y-auto bg-background p-5 sm:p-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-headline text-headline-md text-dark-text">
              Activity &amp; Audit Log
            </h1>
            <p className="font-body text-body-sm text-secondary-text">
              Chronological record of claims, replies, transfers, notes, and
              status updates.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border bg-surface hover:border-primary font-label text-label-md text-dark-text cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded border border-error/25 bg-error-container text-on-error-container font-body text-body-sm flex items-center justify-between gap-2"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="px-2.5 py-1 rounded bg-surface border border-border font-label text-[11px] text-dark-text cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        <div className="bg-surface border border-border rounded-md overflow-hidden">
          {isLoading && items.length === 0 ? (
            <div className="p-5 flex flex-col gap-3">
              <div className="h-12 rounded skeleton-shimmer" />
              <div className="h-12 rounded skeleton-shimmer" />
              <div className="h-12 rounded skeleton-shimmer" />
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-title text-title-md text-dark-text">
                No recent activity yet
              </p>
              <p className="font-body text-body-sm text-secondary-text mt-1">
                Actions taken in the Shared Inbox will appear here in real time.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-border">
              {items.map((log, idx) => (
                <motion.li
                  key={log.id}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.16, delay: Math.min(idx * 0.02, 0.2) }}
                  className="px-4 py-3.5 flex items-start justify-between gap-4 hover:bg-background/60 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-primary shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-label text-label-lg text-dark-text">
                          {log.actor_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-primary-container text-primary font-label text-[10px] uppercase tracking-wide">
                          {log.action_type.replace(/_/g, " ")}
                        </span>
                        {log.ticket_code && (
                          <span className="font-mono text-[11px] text-secondary-text">
                            {log.ticket_code}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-secondary-text mt-0.5 break-words">
                        {Object.keys(log.details ?? {}).length > 0
                          ? Object.entries(log.details)
                              .slice(0, 3)
                              .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v ?? "—")}`)
                              .join(" • ")
                          : "Recorded workspace event"}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-secondary-text tabular-nums shrink-0">
                    {formatShortTime(log.created_at)}
                  </span>
                </motion.li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
