"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import type {
  BackendTicketPriority,
  BackendTicketStatus,
  CustomerTicket,
} from "@/lib/api/customer";

interface EmployeeTicketQueueProps {
  tickets: CustomerTicket[];
  activeTab: "pending" | "resolved";
  onTabChange: (tab: "pending" | "resolved") => void;
  pendingCountLabel: number;
  resolvedCountLabel: number;
  selectedTicketId: string | null;
  onSelectTicket: (ticket: CustomerTicket) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

function getPriorityBadgeClass(priority: BackendTicketPriority): string {
  switch (priority) {
    case "urgent":
      return "bg-error-container text-on-error-container";
    case "high":
      return "bg-warning-container text-on-warning-container";
    case "medium":
    case "low":
      return "bg-surface-subtle text-dark-text";
  }
}

function getStatusBadgeClass(status: BackendTicketStatus): string {
  switch (status) {
    case "open":
    case "assigned":
    case "in_progress":
      return "bg-info-container text-on-info-container";
    case "pending":
      return "bg-warning-container text-on-warning-container";
    case "resolved":
    case "closed":
      return "bg-success-container text-on-success-container";
  }
}

function formatTicketStatusLabel(status: BackendTicketStatus): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatSlaCountdown(slaIso: string): {
  label: string;
  urgent: boolean;
} {
  const target = new Date(slaIso).getTime();
  if (Number.isNaN(target)) return { label: "—", urgent: false };
  const diffMin = Math.round((target - Date.now()) / 60_000);
  if (diffMin <= 0) return { label: "Overdue", urgent: true };
  if (diffMin < 60) return { label: `${diffMin}m left`, urgent: true };
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return {
    label: `${hours}h ${mins}m`,
    urgent: hours < 2,
  };
}

export function EmployeeTicketQueue({
  tickets,
  activeTab,
  onTabChange,
  pendingCountLabel,
  resolvedCountLabel,
  selectedTicketId,
  onSelectTicket,
  isLoading = false,
  errorMessage = null,
  onRetry,
}: EmployeeTicketQueueProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const query = searchQuery.trim().toLowerCase();

  const filteredTickets = tickets.filter((t) => {
    const isResolved = t.status === "resolved" || t.status === "closed";
    if (activeTab === "pending" && isResolved) return false;
    if (activeTab === "resolved" && !isResolved) return false;
    if (!query) return true;
    return (
      t.ticket_code.toLowerCase().includes(query) ||
      t.title.toLowerCase().includes(query) ||
      (t.order_ref ?? "").toLowerCase().includes(query)
    );
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-headline text-headline-sm text-dark-text">
          Assigned Tickets
        </h2>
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
              placeholder="Search code or title…"
              aria-label="Search assigned tickets"
              className="pl-8 pr-2.5 py-1 rounded border border-border bg-surface text-dark-text placeholder:text-secondary-text font-body text-body-sm focus:border-primary focus:outline-none w-44"
            />
          </div>
          <div
            role="tablist"
            aria-label="Filter assigned tickets"
            className="inline-flex rounded border border-border bg-surface p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "pending"}
              onClick={() => onTabChange("pending")}
              className={`px-3 py-1 rounded-sm font-label text-label-md transition-colors duration-state-change cursor-pointer ${
                activeTab === "pending"
                  ? "bg-primary-container text-primary"
                  : "text-secondary-text hover:text-dark-text"
              }`}
            >
              Active ({pendingCountLabel})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "resolved"}
              onClick={() => onTabChange("resolved")}
              className={`px-3 py-1 rounded-sm font-label text-label-md transition-colors duration-state-change cursor-pointer ${
                activeTab === "resolved"
                  ? "bg-primary-container text-primary"
                  : "text-secondary-text hover:text-dark-text"
              }`}
            >
              Resolved ({resolvedCountLabel})
            </button>
          </div>
        </div>
      </div>

      <div className="w-full bg-surface border border-border rounded-md overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center">
            <p className="font-title text-title-md text-dark-text">
              Loading assigned tickets…
            </p>
          </div>
        ) : errorMessage ? (
          <div role="alert" className="p-8 text-center flex flex-col items-center gap-3">
            <p className="font-title text-title-md text-dark-text">
              Unable to load assigned tickets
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
        ) : filteredTickets.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-title text-title-md text-dark-text">
              No {activeTab} tickets assigned
            </p>
            <p className="font-body text-body-sm text-secondary-text mt-1">
              Tickets assigned to you by an administrator will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-background border-b border-border">
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-secondary-text">
                    Ticket
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-secondary-text">
                    Priority
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-secondary-text">
                    SLA Deadline
                  </th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-secondary-text">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTickets.map((ticket) => {
                  const isSelected = ticket.id === selectedTicketId;
                  const isDone =
                    ticket.status === "resolved" || ticket.status === "closed";
                  const sla = formatSlaCountdown(ticket.sla_deadline);
                  return (
                    <tr
                      key={ticket.id}
                      onClick={() => onSelectTicket(ticket)}
                      className={`cursor-pointer transition-colors duration-state-change ${
                        isSelected
                          ? "bg-primary-container/25"
                          : "hover:bg-background"
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-mono-sm tabular-nums ${
                              isSelected ? "text-primary" : "text-secondary-text"
                            }`}
                          >
                            {ticket.ticket_code}
                          </span>
                          <span className="font-label text-label-lg text-dark-text">
                            {ticket.title}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-secondary-text mt-0.5">
                          {ticket.category} • {ticket.detected_language.toUpperCase()}
                          {ticket.order_ref ? ` • ${ticket.order_ref}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm capitalize ${getPriorityBadgeClass(
                            ticket.priority
                          )}`}
                        >
                          {ticket.priority}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3.5 font-mono text-mono-sm tabular-nums ${
                          isDone
                            ? "text-accent-text"
                            : sla.urgent
                            ? "text-error"
                            : "text-dark-text"
                        }`}
                      >
                        {isDone ? "Met" : sla.label}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${getStatusBadgeClass(
                            ticket.status
                          )}`}
                        >
                          {formatTicketStatusLabel(ticket.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
