import { Headphones, LayoutDashboard, Shield } from "lucide-react";
import { RoleCard } from "@/components/landing/RoleCard";

const roles = [
  {
    icon: Headphones,
    badge: "For Customers",
    title: "Customer Portal",
    description:
      "Fast, accessible self-service and guided complaint resolution in the language your customers prefer.",
    capabilities: [
      "Chat with AI in multiple languages",
      "Submit text or voice complaints",
      "Track real-time resolution status",
    ],
    href: "/customer/dashboard",
    ctaLabel: "Preview Customer Portal",
    accentClass: "bg-blue-50 text-blue-700",
  },
  {
    icon: LayoutDashboard,
    badge: "For Support Teams",
    title: "Employee Workspace",
    description:
      "Focused ticket queues enriched with AI context so support agents resolve escalated cases faster.",
    capabilities: [
      "Manage assigned tickets efficiently",
      "View AI summaries & suggested resolutions",
      "Monitor SLA countdowns & priorities",
    ],
    href: "/employee/dashboard",
    ctaLabel: "Preview Employee Workspace",
    accentClass: "bg-teal-50 text-teal-700",
  },
  {
    icon: Shield,
    badge: "For Operations Leaders",
    title: "Admin Command Center",
    description:
      "End-to-end visibility into workforce capacity, complaint trends, and SLA compliance.",
    capabilities: [
      "Monitor live support operations",
      "Manage workforce & smart assignments",
      "Analyze complaint trends & performance",
    ],
    href: "/admin/dashboard",
    ctaLabel: "Preview Admin Command Center",
    accentClass: "bg-indigo-50 text-indigo-900",
  },
];

export function RolesSection() {
  return (
    <section id="solutions" className="py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Three Dedicated Experiences
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            One Platform, Tailored for Every Role
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Customers, support specialists, and administrators each get a
            purpose-built workspace connected by shared intelligence.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {roles.map((role) => (
            <RoleCard key={role.title} {...role} />
          ))}
        </div>
      </div>
    </section>
  );
}
