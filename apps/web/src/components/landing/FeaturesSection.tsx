import {
  BarChart3,
  Bot,
  Languages,
  Mic,
  TicketCheck,
  UserCog,
} from "lucide-react";
import { FeatureCard } from "@/components/landing/FeatureCard";

const features = [
  {
    icon: Languages,
    title: "Multilingual AI Support",
    description:
      "Deliver consistent, natural customer assistance across regional and global languages without forcing users into English-only forms.",
  },
  {
    icon: Mic,
    title: "Voice-Based Complaints",
    description:
      "Capture spoken customer issues through speech-to-text and respond clearly, making complaint registration effortless for every user.",
  },
  {
    icon: TicketCheck,
    title: "Intelligent Ticket Management",
    description:
      "Automatically structure unstructured complaints into categorized, prioritized tickets with full conversation context.",
  },
  {
    icon: Bot,
    title: "Automated Resolution",
    description:
      "Resolve routine order, billing, and status queries immediately using AI workflows while reserving human bandwidth for complex cases.",
  },
  {
    icon: UserCog,
    title: "Smart Employee Assignment",
    description:
      "Route escalated tickets to the right specialist based on workload, domain expertise, and SLA urgency.",
  },
  {
    icon: BarChart3,
    title: "Predictive Analytics",
    description:
      "Surface recurring complaint patterns, SLA breach risks, and workforce bottlenecks before they impact customer trust.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Platform Capabilities
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Built for Fast, Structured Complaint Resolution
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Every layer of Seva Setu AI connects customer communication with
            actionable workforce operations.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <FeatureCard
              key={feature.title}
              icon={feature.icon}
              title={feature.title}
              description={feature.description}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
