import type { LucideIcon } from "lucide-react";

interface FeatureCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  tone: "primary" | "accent";
}

export function FeatureCard({
  icon: Icon,
  title,
  description,
  tone,
}: FeatureCardProps) {
  const iconContainerClass =
    tone === "primary"
      ? "bg-primary-container text-primary"
      : "bg-accent-container text-accent-text";

  return (
    <article className="bg-surface border border-border rounded-md p-6 flex flex-col gap-3 h-full">
      <div
        className={`w-9 h-9 rounded flex items-center justify-center ${iconContainerClass}`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-title text-title-md text-dark-text">{title}</h3>
      <p className="font-body text-body-md text-secondary-text text-pretty">
        {description}
      </p>
    </article>
  );
}
