import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Globe,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";

const previewQueue = [
  {
    id: "SS-1042",
    channel: "Hindi • Voice",
    summary: "Order #89421 delivery delay inquiry",
    status: "AI Resolved",
    tone: "emerald" as const,
  },
  {
    id: "SS-1043",
    channel: "Marathi • Chat",
    summary: "Refund status for UPI transaction",
    status: "Auto-Drafted",
    tone: "blue" as const,
  },
  {
    id: "SS-1044",
    channel: "English • Chat",
    summary: "Enterprise billing discrepancy",
    status: "Escalated • SLA 28m",
    tone: "amber" as const,
  },
];

export function HeroSection() {
  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-white via-slate-50/70 to-slate-50"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8">
        {/* Left Copy */}
        <div className="lg:col-span-6">
          <StatusBadge tone="indigo" className="mb-5">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
            AI First → Human When Needed → Continuous Intelligence
          </StatusBadge>

          <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-5xl lg:leading-[1.12]">
            Customer Support,{" "}
            <span className="text-blue-600">Reimagined with AI.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Resolve customer complaints faster with intelligent multilingual
            assistance, automated workflows and seamless human collaboration.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <LinkButton href="/register" variant="primary" size="lg">
              Get Started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </LinkButton>
            <LinkButton href="#how-it-works" variant="outline" size="lg">
              Explore Platform
            </LinkButton>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Multilingual Text &amp; Voice
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Bot className="h-4 w-4 text-teal-600" aria-hidden="true" />
              Automated Triage &amp; Summaries
            </span>
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-indigo-800" aria-hidden="true" />
              SLA-Guided Escalation
            </span>
          </div>
        </div>

        {/* Right CSS Product Mockup */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-200/60 sm:p-5">
            {/* Mockup Top Chrome */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="ml-2 text-xs font-semibold text-slate-700">
                  Seva Setu AI • Operations Preview
                </span>
              </div>
              <StatusBadge tone="slate">Illustrative UI</StatusBadge>
            </div>

            {/* Mini KPI Row */}
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-slate-500">
                  AI Resolution
                </p>
                <p className="mt-1 text-lg font-bold text-indigo-950">Instant</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-slate-500">
                  Languages
                </p>
                <p className="mt-1 text-lg font-bold text-blue-600">Multi</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-slate-500">
                  SLA Tracking
                </p>
                <p className="mt-1 text-lg font-bold text-teal-600">Active</p>
              </div>
            </div>

            {/* Live-style Queue Preview */}
            <div className="mt-4 space-y-2.5">
              {previewQueue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-indigo-950">
                        {item.id}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-500">{item.channel}</span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-medium text-slate-800">
                      {item.summary}
                    </p>
                  </div>
                  <StatusBadge tone={item.tone} className="shrink-0 self-start sm:self-center">
                    {item.status}
                  </StatusBadge>
                </div>
              ))}
            </div>

            {/* AI Copilot Summary Strip */}
            <div className="mt-4 flex items-start gap-3 rounded-lg border border-indigo-100 bg-indigo-50/60 p-3.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-indigo-950 text-white">
                <Bot className="h-4 w-4 text-teal-400" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-indigo-950">
                    AI Suggested Resolution Ready
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    SLA Protected
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Summarized complaint context, translated customer intent, and
                  recommended next step for agent approval.
                </p>
              </div>
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
