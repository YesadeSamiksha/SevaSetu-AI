import { RoleCard } from "@/components/landing/RoleCard";

const roles = [
  {
    badge: "For Customers",
    badgeClass: "bg-primary-container text-on-primary-container",
    title: "Customer Portal",
    description:
      "A calm, accessible self-service portal where customers chat or speak with multilingual AI, raise complaints, and track resolution status.",
    capabilities: [
      "Multilingual AI chat & voice support",
      "Real-time complaint status & notifications",
      "Direct specialist responses in ticket history",
    ],
    href: "/customer/dashboard",
    ctaLabel: "Open Customer Portal",
  },
  {
    badge: "For Support Teams",
    badgeClass: "bg-accent-container text-on-accent-container",
    title: "Employee Workspace",
    description:
      "An AI-routed workspace built for speed—complete with automated ticket assignment, SLA countdowns, and Sarvam AI response drafts.",
    capabilities: [
      "Automated skill & language ticket routing",
      "AI-generated complaint summaries & drafts",
      "Customer-visible replies & private internal notes",
    ],
    href: "/employee/dashboard",
    ctaLabel: "Open Employee Workspace",
  },
];

export function RolesSection() {
  return (
    <section id="solutions" className="py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="max-w-2xl flex flex-col gap-3">
          <h2 className="font-headline text-headline-lg text-dark-text">
            One platform, tailored to customers and support teams
          </h2>
          <p className="font-body text-body-lg text-secondary-text">
            Dedicated workspaces for customers seeking fast multilingual
            resolutions and specialists handling AI-routed tickets.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {roles.map((role) => (
            <RoleCard key={role.title} {...role} />
          ))}
        </div>
      </div>
    </section>
  );
}
