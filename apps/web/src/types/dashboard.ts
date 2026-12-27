import type { LucideIcon } from "lucide-react";

export type LanguageCode =
  | "en"
  | "hi"
  | "mr"
  | "ta"
  | "te"
  | "bn"
  | "kn"
  | "ml"
  | "gu"
  | "pa"
  | "od";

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
  notificationType?: string;
  isRead?: boolean;
}

export interface DashboardUser {
  initials: string;
  name: string;
  roleLabel: string;
}

export type ComplaintStatus = "In Progress" | "Resolved" | "Pending";

export interface CustomerComplaint {
  id: string;
  ticketCode?: string;
  summary: string;
  orderId: string;
  status: ComplaintStatus;
  lastUpdated: string;
}

export interface ChatMessage {
  id: string;
  sender: "ai" | "user" | "employee";
  text: string;
  timestamp: string;
}

export type TicketPriority = "Urgent" | "High" | "Normal";
export type TicketStatus = "In Progress" | "Pending" | "Resolved";

export interface EmployeeTicket {
  id: string;
  title: string;
  customerName: string;
  languageRoute: string;
  detectedLanguage: string;
  orderRef: string;
  category: string;
  priority: TicketPriority;
  slaTimer: string;
  slaUrgent?: boolean;
  status: TicketStatus;
  aiSummary: string;
  suggestedPolicy: string;
  matchScore: string;
  draftLabel: string;
  draftReply: string;
}

export interface EmployeeActivityItem {
  id: string;
  type: "resolved" | "escalated";
  ticketId: string;
  description: string;
  actor: string;
  timestamp: string;
}

export interface AdminKpi {
  label: string;
  value: string;
  sublabel: string;
  valueTone?: "default" | "accent";
  sublabelTone?: "default" | "accent" | "warning";
}

export interface ComplaintTrendPoint {
  day: string;
  totalCount: number;
  aiResolvedCount: number;
  totalHeight: number;
  aiHeight: number;
  xTotal: number;
  xAi: number;
  xLabel: number;
}

export interface TicketCategoryShare {
  label: string;
  percentage: number;
  barClass: string;
}

export interface EmployeeWorkloadRow {
  specialist: string;
  queue: string;
  activeTickets: number;
  avgHandle: string;
  slaRate: string;
  slaHealthy: boolean;
}

export interface AdminActivityItem {
  id: string;
  message: string;
  meta: string;
}
