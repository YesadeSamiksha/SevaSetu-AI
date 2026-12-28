"use client";

import { motion } from "motion/react";
import type {
  EmployeeTicket,
  TicketPriority,
  TicketStatus,
} from "@/types/dashboard";

interface EmployeeTicketQueueProps {
  tickets: EmployeeTicket[];
  activeTab: "pending" | "resolved";
  onTabChange: (tab: "pending" | "resolved") => void;
  pendingCountLabel: number;
  resolvedCountLabel: number;
  selectedTicketId: string;
  onSelectTicket: (ticket: EmployeeTicket) => void;
}

function getPriorityBadgeClass(priority: TicketPriority): string {
  switch (priority) {
    case "Urgent":
      return "bg-error-container text-on-error-container";
    case "High":
      return "bg-warning-container text-on-warning-container";
    case "Normal":
      return "bg-surface-subtle text-dark-text";
  }
}

function getStatusBadgeClass(status: TicketStatus): string {
  switch (status) {
    case "In Progress":
      return "bg-info-container text-on-info-container";
    case "Pending":
      return "bg-warning-container text-on-warning-container";
    case "Resolved":
      return "bg-success-container text-on-success-container";
  }
}

export function EmployeeTicketQueue({
  tickets,
  activeTab,
  onTabChange,
  pendingCountLabel,
  resolvedCountLabel,
  selectedTicketId,
  onSelectTicket,
}: EmployeeTicketQueueProps) {
  const filteredTickets =
    activeTab === "pending"
      ? tickets.filter((t) => t.status !== "Resolved")
      : tickets.filter((t) => t.status === "Resolved");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-headline text-headline-sm text-dark-text">
          Assigned Tickets
        </h2>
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
            className={`relative px-3 py-1 rounded-sm font-label text-label-md transition-colors duration-state-change cursor-pointer ${
              activeTab === "pending"
                ? "text-primary"
                : "text-secondary-text hover:text-dark-text"
            }`}
          >
            {activeTab === "pending" && (
              <motion.span
                layoutId="employee-queue-tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-sm bg-primary-container"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">Pending ({pendingCountLabel})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "resolved"}
            onClick={() => onTabChange("resolved")}
            className={`relative px-3 py-1 rounded-sm font-label text-label-md transition-colors duration-state-change cursor-pointer ${
              activeTab === "resolved"
                ? "text-primary"
                : "text-secondary-text hover:text-dark-text"
            }`}
          >
            {activeTab === "resolved" && (
              <motion.span
                layoutId="employee-queue-tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-sm bg-primary-container"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">Resolved ({resolvedCountLabel})</span>
          </button>
        </div>
      </div>

      <div className="w-full bg-surface border border-border rounded-md overflow-hidden">
        {filteredTickets.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-title text-title-md text-dark-text">
              No {activeTab} tickets in this view
            </p>
            <p className="font-body text-body-sm text-secondary-text mt-1">
              Switch tabs to inspect other tickets in your queue.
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
                    Ticket
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    Priority
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    SLA Timer
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-secondary-text"
                  >
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTickets.map((ticket) => {
                  const isSelected = ticket.id === selectedTicketId;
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
                            {ticket.id}
                          </span>
                          <span className="font-label text-label-lg text-dark-text">
                            {ticket.title}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-secondary-text mt-0.5">
                          {ticket.customerName} • {ticket.languageRoute}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${getPriorityBadgeClass(
                            ticket.priority
                          )}`}
                        >
                          {ticket.priority}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3.5 font-mono text-mono-sm tabular-nums ${
                          ticket.status === "Resolved"
                            ? "text-accent-text"
                            : ticket.slaUrgent
                            ? "text-error"
                            : "text-dark-text"
                        }`}
                      >
                        {ticket.status === "Resolved" ? "Met" : ticket.slaTimer}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm ${getStatusBadgeClass(
                            ticket.status
                          )}`}
                        >
                          {ticket.status}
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
