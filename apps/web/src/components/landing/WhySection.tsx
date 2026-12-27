import { CheckCircle2 } from "lucide-react";

const benefits = [
  {
    title: "Faster support resolution",
    description:
      "Immediate AI triage and automated responses eliminate wait times for routine complaints.",
  },
  {
    title: "Multilingual accessibility",
    description:
      "Serve diverse customer bases seamlessly across regional languages via text and voice.",
  },
  {
    title: "Reduced repetitive workload",
    description:
      "Offload repetitive order and status queries so support specialists focus on high-value cases.",
  },
  {
    title: "Intelligent human handover",
    description:
      "When escalation is needed, employees receive full summaries and suggested resolutions.",
  },
  {
    title: "Data-driven decision-making",
    description:
      "Turn every resolved ticket into operational visibility for SLA compliance and workforce planning.",
  },
];

export function WhySection() {
  return (
    <section className="border-t border-slate-200/80 bg-white py-16 sm:py-20">
      <div className="mx-auto grid max-w-7xl items-start gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Why Seva Setu AI
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Designed for Real Operations, Not Generic Chat
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Traditional chatbots leave customers stranded and teams overwhelmed.
            Seva Setu AI bridges automated resolution with structured workforce
            execution.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          {benefits.map((benefit) => (
            <div
              key={benefit.title}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-5"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-teal-600"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {benefit.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {benefit.description}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
