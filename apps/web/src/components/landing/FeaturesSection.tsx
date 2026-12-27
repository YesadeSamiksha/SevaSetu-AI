import {
  AudioLines,
  CheckCircle2,
  GitBranch,
  Languages,
  TrendingUp,
  Users,
} from "lucide-react";
import { FeatureCard } from "@/components/landing/FeatureCard";

const features = [
  {
    icon: Languages,
    tone: "primary" as const,
    title: "Multilingual AI Support",
    description:
      "Understand and respond to customers in 40+ regional and global languages with accurate, context-preserving translation.",
  },
  {
    icon: AudioLines,
    tone: "accent" as const,
    title: "Voice-Based Assistance",
    description:
      "Capture spoken complaints cleanly, transcribe call audio in real time, and surface structured summaries for agents.",
  },
  {
    icon: CheckCircle2,
    tone: "primary" as const,
    title: "Automated Complaint Resolution",
    description:
      "Resolve standard order tracking, invoice corrections, and policy checks automatically using approved business rules.",
  },
  {
    icon: GitBranch,
    tone: "accent" as const,
    title: "Intelligent Ticket Assignment",
    description:
      "Route complex complaints to the right specialist based on urgency, SLA deadlines, language, and live team workload.",
  },
  {
    icon: Users,
    tone: "primary" as const,
    title: "Employee Collaboration",
    description:
      "Share internal notes, escalation context, and AI-drafted resolution steps across billing, logistics, and support teams.",
  },
  {
    icon: TrendingUp,
    tone: "accent" as const,
    title: "Predictive Analytics",
    description:
      "Spot emerging complaint spikes, monitor SLA compliance, and measure resolution velocity before bottlenecks form.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="max-w-2xl flex flex-col gap-3">
          <h2 className="font-headline text-headline-lg text-dark-text text-balance">
            Built for clarity at every stage of support
          </h2>
          <p className="font-body text-body-lg text-secondary-text text-pretty">
            Replace fragmented inboxes with a single system that understands
            complaints, resolves routine requests, and equips agents with
            verified context.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {features.map((feature) => (
            <FeatureCard key={feature.title} {...feature} />
          ))}
        </div>
      </div>
    </section>
  );
}
