import type { AdminActivityItem } from "@/types/dashboard";

interface AdminRecentActivityProps {
  items: AdminActivityItem[];
}

export function AdminRecentActivity({ items }: AdminRecentActivityProps) {
  return (
    <section
      id="activity"
      className="lg:col-span-4 bg-surface border border-border rounded-md p-5 flex flex-col gap-4"
    >
      <h2 className="font-title text-title-md text-dark-text">
        Recent Activity
      </h2>
      <ul className="flex flex-col gap-3 divide-y divide-border">
        {items.map((item, index) => (
          <li
            key={item.id}
            className={`${index === 0 ? "pt-1" : "pt-3"} flex flex-col gap-1`}
          >
            <p className="font-body text-body-sm text-dark-text text-balance">
              {item.message}
            </p>
            <span className="font-body text-body-sm text-secondary-text tabular-nums">
              {item.meta}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
