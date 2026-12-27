"use client";

import { useState } from "react";
import type { ComplaintStatus, CustomerComplaint } from "@/types/dashboard";

interface CustomerComplaintsTableProps {
  complaints: CustomerComplaint[];
  selectedComplaintId: string | null;
  onSelectComplaint: (complaint: CustomerComplaint) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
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
  selectedComplaintId,
  onSelectComplaint,
  isLoading = false,
  errorMessage = null,
  onRetry,
}: CustomerComplaintsTableProps) {
  const [statusFilter, setStatusFilter] = useState<"All" | ComplaintStatus>("All");

  const filtered =
    statusFilter === "All"
      ? complaints
      : complaints.filter((item) => item.status === statusFilter);

  return (
    <section id="complaints" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-headline text-headline-sm text-dark-text">
          Recent Complaints
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Filter complaints by status"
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
                  className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change cursor-pointer ${
                    active
                      ? "bg-primary-container text-primary"
                      : "text-secondary-text hover:text-dark-text"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStatusFilter("All")}
            className="font-label text-label-md text-primary hover:text-primary-hover cursor-pointer"
          >
            View all requests
          </button>
        </div>
      </div>

      <div className="w-full bg-surface border border-border rounded-md overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-dark-text">
              Loading your complaints…
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              Fetching your latest support tickets.
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="p-8 text-center flex flex-col items-center gap-3"
          >
            <p className="font-title text-title-md text-dark-text">
              Unable to load complaints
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
                Retry
              </button>
            )}
          </div>
        ) : complaints.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-dark-text">
              No support complaints yet
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              Start an AI support chat above whenever you need help with an
              order or billing question.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center gap-2">
            <p className="font-title text-title-md text-dark-text">
              No complaints match &ldquo;{statusFilter}&rdquo;
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              Select another status filter or start a new AI support chat to
              register a complaint.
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
                    Request ID
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    Complaint Summary
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    Order
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text text-right"
                  >
                    Last Updated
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
                          <span>{item.status}</span>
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
    </section>
  );
}
