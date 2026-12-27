import { CheckCircle2, GitBranch } from "lucide-react";
import type { EmployeeActivityItem } from "@/types/dashboard";

interface EmployeeRecentActivityProps {
  items: EmployeeActivityItem[];
}

export function EmployeeRecentActivity({ items }: EmployeeRecentActivityProps) {
  return (
    <section
      id="activity"
      className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4"
    >
      <h3 className="font-title text-title-md text-dark-text">
        Recent Activity
      </h3>
      <ul className="flex flex-col gap-3 divide-y divide-border">
        {items.map((item, index) => (
          <li
            key={item.id}
            className={`flex items-start justify-between gap-3 ${
              index === 0 ? "pt-1" : "pt-3"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {item.type === "resolved" ? (
                <CheckCircle2
                  className="h-[18px] w-[18px] text-accent-text mt-0.5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <GitBranch
                  className="h-[18px] w-[18px] text-primary mt-0.5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="font-body text-body-sm text-dark-text">
                  {item.type === "resolved" ? "Ticket " : "AI triage escalated "}
                  <span className="font-mono text-mono-sm">{item.ticketId}</span>{" "}
                  {item.description}
                </p>
                <span className="font-body text-body-sm text-secondary-text">
                  {item.actor}
                </span>
              </div>
            </div>
            <span className="font-body text-body-sm text-secondary-text shrink-0 tabular-nums">
              {item.timestamp}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
