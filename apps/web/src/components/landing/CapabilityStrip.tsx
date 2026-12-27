import { BrainCircuit, Cpu, Globe2, Users } from "lucide-react";

const capabilities = [
  { icon: Globe2, label: "Multilingual AI" },
  { icon: Cpu, label: "Intelligent Resolution" },
  { icon: Users, label: "Human Escalation" },
  { icon: BrainCircuit, label: "Workforce Intelligence" },
];

export function CapabilityStrip() {
  return (
    <section
      aria-label="Core platform capabilities"
      className="border-b border-slate-200/80 bg-white"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-6 sm:px-6 lg:grid-cols-4 lg:px-8">
        {capabilities.map(({ icon: Icon, label }) => (
          <div
            key={label}
            className="flex items-center justify-center gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-800"
          >
            <Icon className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
            <span>{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
