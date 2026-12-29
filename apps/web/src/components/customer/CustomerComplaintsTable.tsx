"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { motion } from "motion/react";
import {
  CUSTOMER_UI_EN,
  type CustomerUiDictionary,
} from "@/lib/i18n/customer-ui";
import type { ComplaintStatus, CustomerComplaint } from "@/types/dashboard";

interface CustomerComplaintsTableProps {
  complaints: CustomerComplaint[];
  totalCount?: number;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  selectedComplaintId: string | null;
  onSelectComplaint: (complaint: CustomerComplaint) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  t?: CustomerUiDictionary;
}

const statusFilters: Array<"All" | ComplaintStatus> = [
  "All",
  "In Progress",
  "Resolved",
  "Pending",
];

function getStatusBadgeClasses(status: ComplaintStatus): {
  pill: string;
  dot: string;
} {
  switch (status) {
    case "In Progress":
      return {
        pill: "bg-info-container text-on-info-container",
        dot: "bg-primary",
      };
    case "Resolved":
      return {
        pill: "bg-success-container text-on-success-container",
        dot: "bg-accent",
      };
    case "Pending":
      return {
        pill: "bg-warning-container text-on-warning-container",
        dot: "bg-warning",
      };
  }
}

export function CustomerComplaintsTable({
  complaints,
  totalCount,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  selectedComplaintId,
  onSelectComplaint,
  isLoading = false,
  errorMessage = null,
  onRetry,
  t = CUSTOMER_UI_EN,
}: CustomerComplaintsTableProps) {
  const [statusFilter, setStatusFilter] = useState<"All" | ComplaintStatus>("All");
  const [searchQuery, setSearchQuery] = useState("");

  const statusLabel = (s: "All" | ComplaintStatus): string => {
    switch (s) {
      case "All":
        return t.filterAll;
      case "In Progress":
        return t.filterInProgress;
      case "Pending":
        return t.filterPending;
      case "Resolved":
        return t.filterResolved;
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = complaints.filter((item) => {
    if (statusFilter !== "All" && item.status !== statusFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      (item.ticketCode ?? item.id).toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery) ||
      item.orderId.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <section id="complaints" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="font-headline text-headline-sm text-dark-text">
            {t.recentComplaints}
          </h2>
          {typeof totalCount === "number" && (
            <span className="font-label text-label-sm text-secondary-text tabular-nums">
              ({complaints.length} / {totalCount})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="h-3.5 w-3.5 text-secondary-text absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="pl-8 pr-2.5 py-1 rounded border border-border bg-surface text-dark-text placeholder:text-secondary-text font-body text-body-sm focus:border-primary focus:outline-none w-44 sm:w-52"
            />
          </div>
          <div
            role="tablist"
            aria-label={t.recentComplaints}
            className="inline-flex items-center rounded border border-border bg-surface p-0.5"
          >
            {statusFilters.map((tab) => {
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab)}
                  className={`relative px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change cursor-pointer ${
                    active
                      ? "text-primary"
                      : "text-secondary-text hover:text-dark-text"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="customer-complaints-tab-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-sm bg-primary-container"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{tab}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStatusFilter("All")}
            className="font-label text-label-md text-primary hover:text-primary-hover cursor-pointer"
          >
            {t.viewAllRequests}
          </button>
        </div>
      </div>

      <div className="w-full bg-surface border border-border rounded-md overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-dark-text">
              {t.loadingComplaints}
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              {t.loadingComplaintsSub}
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="p-8 text-center flex flex-col items-center gap-3"
          >
            <p className="font-title text-title-md text-dark-text">
              {t.errorComplaints}
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              {errorMessage}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-3 py-1.5 rounded border border-border bg-background hover:bg-surface-subtle font-label text-label-sm text-dark-text cursor-pointer"
              >
                {t.retry}
              </button>
            )}
          </div>
        ) : complaints.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-dark-text">
              {t.emptyComplaints}
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              {t.emptyComplaintsSub}
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-dark-text">
              {t.emptyFilter}
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              {t.emptyComplaintsSub}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-background border-b border-border">
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    {t.colRequestId}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    {t.colSummary}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    {t.colOrder}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    {t.colStatus}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text text-right"
                  >
                    {t.colLastUpdated}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((item) => {
                  const badge = getStatusBadgeClasses(item.status);
                  const isSelected = selectedComplaintId === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectComplaint(item)}
                      className={`cursor-pointer transition-colors duration-state-change ${
                        isSelected
                          ? "bg-primary-container/25"
                          : "hover:bg-background"
                      }`}
                    >
                      <td
                        className={`px-4 py-3.5 font-mono text-mono-sm tabular-nums ${
                          item.status === "In Progress"
                            ? "text-primary"
                            : "text-secondary-text"
                        }`}
                      >
                        {item.ticketCode ?? item.id}
                      </td>
                      <td className="px-4 py-3.5 font-label text-label-lg text-dark-text">
                        {item.summary}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-mono-sm text-secondary-text tabular-nums">
                        {item.orderId}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          role="status"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-sm ${badge.pill}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}
                            aria-hidden="true"
                          />
                          <span>{statusLabel(item.status)}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-secondary-text text-right tabular-nums">
                        {item.lastUpdated}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {hasMore && onLoadMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={isLoadingMore}
            onClick={onLoadMore}
            className="px-4 py-1.5 rounded border border-border bg-surface hover:bg-surface-subtle font-label text-label-md text-dark-text cursor-pointer disabled:opacity-50"
          >
            {isLoadingMore ? t.loadingMore : t.loadMore}
          </button>
        </div>
      )}
    </section>
  );
}
