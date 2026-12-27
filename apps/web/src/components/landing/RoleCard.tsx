import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

interface RoleCardProps {
  badge: string;
  badgeClass: string;
  title: string;
  description: string;
  capabilities: string[];
  href: string;
  ctaLabel: string;
}

export function RoleCard({
  badge,
  badgeClass,
  title,
  description,
  capabilities,
  href,
  ctaLabel,
}: RoleCardProps) {
  return (
    <article className="bg-surface border border-border rounded-md p-6 flex flex-col justify-between gap-6">
      <div className="flex flex-col gap-3">
        <span
          className={`self-start px-2.5 py-0.5 rounded-full font-label text-label-sm ${badgeClass}`}
        >
          {badge}
        </span>
        <h3 className="font-headline text-headline-md text-dark-text">
          {title}
        </h3>
        <p className="font-body text-body-md text-secondary-text">
          {description}
        </p>
        <ul className="pt-2 flex flex-col gap-2 font-body text-body-sm text-dark-text">
          {capabilities.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <Check
                className="h-4 w-4 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
      <Link
        href={href}
        className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary hover:text-primary-hover"
      >
        {ctaLabel}
        <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
      </Link>
    </article>
  );
}
