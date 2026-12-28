interface EmployeeSummaryCardsProps {
  pendingCount: number;
  resolvedCount: number;
  urgentCount: number;
  totalAssigned: number;
  nextSlaTimer: string;
  nextSlaTicketCode: string;
}

export function EmployeeSummaryCards({
  pendingCount,
  resolvedCount,
  urgentCount,
  totalAssigned,
  nextSlaTimer,
  nextSlaTicketCode,
}: EmployeeSummaryCardsProps) {
  return (
    <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="bg-surface border border-border rounded-md p-4 flex items-center justify-between">
        <div>
          <p className="font-label text-label-md text-secondary-text">
            Active Queue
          </p>
          <p className="font-headline text-headline-md text-dark-text tabular-nums mt-1">
            {pendingCount}
          </p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
          {urgentCount} Urgent
        </span>
      </div>

      <div className="bg-surface border border-border rounded-md p-4 flex items-center justify-between">
        <div>
          <p className="font-label text-label-md text-secondary-text">
            Resolved
          </p>
          <p className="font-headline text-headline-md text-dark-text tabular-nums mt-1">
            {resolvedCount}
          </p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm tabular-nums">
          {totalAssigned} Assigned
        </span>
      </div>

      <div className="bg-surface border border-border rounded-md p-4 flex items-center justify-between">
        <div>
          <p className="font-label text-label-md text-secondary-text">
            Next SLA Deadline
          </p>
          <p
            className={`font-mono text-headline-md tabular-nums mt-1 ${
              nextSlaTimer === "Met" ? "text-accent-text" : "text-error"
            }`}
          >
            {nextSlaTimer}
          </p>
        </div>
        <span className="font-mono text-mono-sm text-secondary-text tabular-nums">
          {nextSlaTicketCode}
        </span>
      </div>
    </section>
  );
}
