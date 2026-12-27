import { RoleCard } from "@/components/landing/RoleCard";

const roles = [
  {
    badge: "For Customers",
    badgeClass: "bg-primary-container text-on-primary-container",
    title: "Customer Portal",
    description:
      "A calm, accessible self-service portal where customers chat with multilingual AI, track complaint status, and get instant order help.",
    capabilities: [
      "Instant AI chat & language switching",
      "Clear complaint status timeline",
      "One-click order & refund shortcuts",
    ],
    href: "/customer/dashboard",
    ctaLabel: "Preview Customer Portal",
  },
  {
    badge: "For Support Teams",
    badgeClass: "bg-accent-container text-on-accent-container",
    title: "Employee Workspace",
    description:
      "A distraction-free queue built for speed—complete with live SLA countdowns, AI complaint summaries, and suggested resolutions.",
    capabilities: [
      "Priority queues & SLA countdowns",
      "AI-generated complaint summaries",
      "Policy-backed resolution drafts",
    ],
    href: "/employee/dashboard",
    ctaLabel: "Preview Employee Workspace",
  },
  {
    badge: "For Operations Leads",
    badgeClass: "bg-surface-subtle text-dark-text",
    title: "Admin Command Center",
    description:
      "Enterprise visibility into AI resolution rates, SLA compliance, complaint volume trends, and team workload distribution.",
    capabilities: [
      "Real-time SLA & resolution KPIs",
      "Category & trend visualizations",
      "Balanced employee workload tracking",
    ],
    href: "/admin/dashboard",
    ctaLabel: "Preview Admin Center",
  },
];

export function RolesSection() {
  return (
    <section id="solutions" className="py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="max-w-2xl flex flex-col gap-3">
          <h2 className="font-headline text-headline-lg text-dark-text">
            One platform, tailored to every role
          </h2>
          <p className="font-body text-body-lg text-secondary-text">
            Dedicated workspaces for customers seeking answers, employees
            resolving tickets, and operations leads managing performance.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {roles.map((role) => (
            <RoleCard key={role.title} {...role} />
          ))}
        </div>
      </div>
    </section>
  );
}
