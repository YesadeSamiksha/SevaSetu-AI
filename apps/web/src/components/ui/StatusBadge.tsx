import type { ReactNode } from "react";

export type BadgeTone =
  | "success"
  | "info"
  | "warning"
  | "error"
  | "primary"
  | "accent"
  | "neutral";

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const toneStyles: Record<BadgeTone, string> = {
  success: "bg-success-container text-on-success-container",
  info: "bg-info-container text-on-info-container",
  warning: "bg-warning-container text-on-warning-container",
  error: "bg-error-container text-on-error-container",
  primary: "bg-primary-container text-on-primary-container",
  accent: "bg-accent-container text-on-accent-container",
  neutral: "bg-surface-subtle text-dark-text",
};

export function StatusBadge({
  tone = "neutral",
  children,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-label text-label-sm ${toneStyles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
