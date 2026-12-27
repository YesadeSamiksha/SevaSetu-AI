import Link from "next/link";
import { ArrowRight, CheckCircle2, type LucideIcon } from "lucide-react";

interface RoleCardProps {
  icon: LucideIcon;
  badge: string;
  title: string;
  description: string;
  capabilities: string[];
  href: string;
  ctaLabel: string;
  accentClass?: string;
}

export function RoleCard({
  icon: Icon,
  badge,
  title,
  description,
  capabilities,
  href,
  ctaLabel,
  accentClass = "bg-indigo-50 text-indigo-900",
}: RoleCardProps) {
  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-7 shadow-xs transition-all duration-200 hover:border-slate-300 hover:shadow-md">
      <div>
        <div className="flex items-center justify-between gap-3">
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-lg ${accentClass}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
            {badge}
          </span>
        </div>

        <h3 className="mt-5 text-xl font-semibold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {description}
        </p>

        <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-5">
          {capabilities.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-sm text-slate-700"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-7 pt-2">
        <Link
          href={href}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 transition-colors hover:text-indigo-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          {ctaLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
