import type { LucideIcon } from "lucide-react";

export type LanguageCode = "en" | "hi" | "ta" | "bn";

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  greeting: string;
}

export interface SidebarNavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string | number;
  badgeTone?: "primary" | "neutral";
}

export interface NotificationItem {
  id: string;
  message: string;
  timestamp: string;
}

export interface DashboardUser {
  initials: string;
  name: string;
  roleLabel: string;
}

export type ComplaintStatus = "In Progress" | "Resolved" | "Pending";

export interface CustomerComplaint {
  id: string;
  summary: string;
  orderId: string;
  status: ComplaintStatus;
  lastUpdated: string;
}

export interface ChatMessage {
  id: string;
  sender: "ai" | "user";
  text: string;
  timestamp: string;
}
