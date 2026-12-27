import type { AdminKpi } from "@/types/dashboard";

interface AdminKpiGridProps {
  kpis: AdminKpi[];
}

export function AdminKpiGrid({ kpis }: AdminKpiGridProps) {
  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {kpis.map((kpi, index) => {
        const valueColor =
          kpi.valueTone === "accent" ? "text-accent-text" : "text-dark-text";
        const sublabelColor =
          kpi.sublabelTone === "accent"
            ? "text-accent-text"
            : kpi.sublabelTone === "warning"
            ? "text-warning"
            : "text-secondary-text";

        return (
          <article
            key={kpi.label}
            className={`bg-surface border border-border rounded-md p-4 flex flex-col gap-1.5 ${
              index === kpis.length - 1 ? "sm:col-span-2 lg:col-span-1" : ""
            }`}
          >
            <span className="font-label text-label-md text-secondary-text">
              {kpi.label}
            </span>
            <span
              className={`font-headline text-headline-md tabular-nums ${valueColor}`}
            >
              {kpi.value}
            </span>
            <span
              className={`font-body text-body-sm tabular-nums ${sublabelColor}`}
            >
              {kpi.sublabel}
            </span>
          </article>
        );
      })}
    </section>
  );
}
