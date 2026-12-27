import type { EmployeeWorkloadRow } from "@/types/dashboard";

interface EmployeeWorkloadTableProps {
  rows: EmployeeWorkloadRow[];
}

export function EmployeeWorkloadTable({ rows }: EmployeeWorkloadTableProps) {
  return (
    <section id="workload" className="lg:col-span-8 flex flex-col gap-3">
      <h2 className="font-headline text-headline-sm text-dark-text">
        Employee Workload
      </h2>
      <div className="w-full bg-surface border border-border rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-background border-b border-border">
                <th
                  scope="col"
                  className="px-4 py-3 font-label text-label-md text-secondary-text"
                >
                  Specialist
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 font-label text-label-md text-secondary-text"
                >
                  Queue
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 font-label text-label-md text-secondary-text"
                >
                  Active Tickets
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 font-label text-label-md text-secondary-text"
                >
                  Avg Handle
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 font-label text-label-md text-secondary-text text-right"
                >
                  SLA Rate
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr
                  key={row.specialist}
                  className="hover:bg-background transition-colors duration-state-change"
                >
                  <td className="px-4 py-3.5 font-label text-label-lg text-dark-text">
                    {row.specialist}
                  </td>
                  <td className="px-4 py-3.5 font-body text-body-sm text-secondary-text">
                    {row.queue}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-mono-sm text-dark-text tabular-nums">
                    {row.activeTickets}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-mono-sm text-secondary-text tabular-nums">
                    {row.avgHandle}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm tabular-nums ${
                        row.slaHealthy
                          ? "bg-success-container text-on-success-container"
                          : "bg-warning-container text-on-warning-container"
                      }`}
                    >
                      {row.slaRate}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
