import {
  ArrowRight,
  BarChart2,
  Brain,
  Headphones,
  MessageSquare,
  Zap,
} from "lucide-react";

const steps = [
  {
    icon: MessageSquare,
    iconColor: "text-primary",
    title: "Customer Message",
    description: "Submitted via portal, voice, or chat in any language.",
  },
  {
    icon: Brain,
    iconColor: "text-accent-text",
    title: "AI Understanding",
    description: "Detects intent, urgency, order ID, and SLA priority.",
  },
  {
    icon: Zap,
    iconColor: "text-primary",
    title: "Smart Resolution",
    description: "Auto-resolves routine cases or prepares a verified draft.",
  },
  {
    icon: Headphones,
    iconColor: "text-accent-text",
    title: "Human Support",
    description: "Specialists step in with full context and one-click actions.",
  },
  {
    icon: BarChart2,
    iconColor: "text-primary",
    title: "Insights",
    description: "Leaders track SLA compliance, root causes, and team load.",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="bg-surface border-y border-border py-16 lg:py-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="max-w-2xl flex flex-col gap-3">
          <h2 className="font-headline text-headline-lg text-dark-text">
            How It Works
          </h2>
          <p className="font-body text-body-lg text-secondary-text">
            A structured resolution pipeline that keeps customers informed and
            teams focused.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-stretch">
          {steps.map(({ icon: Icon, iconColor, title, description }, index) => (
            <div
              key={title}
              className="bg-background border border-border rounded-md p-5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <Icon className={`h-5 w-5 ${iconColor}`} aria-hidden="true" />
                {index < steps.length - 1 && (
                  <ArrowRight
                    className="h-[18px] w-[18px] text-secondary-text hidden md:inline-block"
                    aria-hidden="true"
                  />
                )}
              </div>
              <h3 className="font-title text-title-md text-dark-text">{title}</h3>
              <p className="font-body text-body-sm text-secondary-text">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
