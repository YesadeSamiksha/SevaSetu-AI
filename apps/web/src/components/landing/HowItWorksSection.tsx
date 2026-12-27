import {
  ArrowRight,
  Brain,
  CheckCircle,
  LineChart,
  MessageSquareWarning,
  UserCheck,
} from "lucide-react";

const steps = [
  {
    step: "01",
    icon: MessageSquareWarning,
    title: "Customer Complaint",
    description: "Text or voice issue submitted in the customer's preferred language.",
  },
  {
    step: "02",
    icon: Brain,
    title: "AI Understands",
    description: "Extracts intent, sentiment, order context, and urgency level.",
  },
  {
    step: "03",
    icon: CheckCircle,
    title: "Automated Resolution",
    description: "Resolves eligible queries immediately with verified workflows.",
  },
  {
    step: "04",
    icon: UserCheck,
    title: "Human Escalation if Needed",
    description: "Hands over complex tickets with AI summaries and suggested fixes.",
  },
  {
    step: "05",
    icon: LineChart,
    title: "Continuous Intelligence",
    description: "Feeds resolution outcomes back into SLA and trend analytics.",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="border-y border-slate-200/80 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Workflow Architecture
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            How Seva Setu AI Works
          </h2>
          <p className="mt-3 text-base text-slate-600">
            A clear operational pipeline from initial complaint to measurable
            intelligence.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-5">
          {steps.map(({ step, icon: Icon, title, description }, index) => (
            <div key={step} className="relative flex flex-col">
              <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-950 text-white">
                    <Icon className="h-4 w-4 text-teal-400" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-400">
                    {step}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {description}
                </p>
              </div>

              {index < steps.length - 1 && (
                <ArrowRight
                  className="pointer-events-none absolute -right-4 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-slate-400 md:block"
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
