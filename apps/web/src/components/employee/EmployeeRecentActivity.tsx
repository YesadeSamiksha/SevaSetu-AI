import { CheckCircle2, GitBranch } from "lucide-react";
import type { EmployeeAuditLog } from "@/lib/api/employee";

interface EmployeeRecentActivityProps {
  items: EmployeeAuditLog[];
  isLoading?: boolean;
}

function formatActivityTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function EmployeeRecentActivity({
  items,
  isLoading = false,
}: EmployeeRecentActivityProps) {
  return (
    <section
      id="activity"
      className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4"
    >
      <h3 className="font-title text-title-md text-dark-text">
        Recent Activity
      </h3>
      {isLoading ? (
        <p className="font-body text-body-sm text-secondary-text">
          Loading recent activity…
        </p>
      ) : items.length === 0 ? (
        <p className="font-body text-body-sm text-secondary-text">
          No recent activity recorded yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-3 divide-y divide-border">
          {items.map((item, index) => {
            const isResolved = item.action_type === "ticket_status_updated";
            return (
              <li
                key={item.id}
                className={`flex items-start justify-between gap-3 ${
                  index === 0 ? "pt-1" : "pt-3"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {isResolved ? (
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
                      {item.action_type.replace(/_/g, " ")}{" "}
                      {item.ticket_code && (
                        <span className="font-mono text-mono-sm">
                          ({item.ticket_code})
                        </span>
                      )}
                    </p>
                    <span className="font-body text-body-sm text-secondary-text">
                      By {item.actor_name}
                    </span>
                  </div>
                </div>
                <span className="font-body text-body-sm text-secondary-text shrink-0 tabular-nums">
                  {formatActivityTime(item.created_at)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
