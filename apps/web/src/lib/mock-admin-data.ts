import type {
  AdminActivityItem,
  AdminKpi,
  ComplaintTrendPoint,
  DashboardUser,
  EmployeeWorkloadRow,
  NotificationItem,
  TicketCategoryShare,
} from "@/types/dashboard";

export const ADMIN_USER: DashboardUser = {
  initials: "VR",
  name: "Vikram Rao",
  roleLabel: "VP Support Operations",
};

export const ADMIN_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "an-1",
    message: "Logistics queue spike detected (+18% volume in West region).",
    timestamp: "1 hour ago",
  },
  {
    id: "an-2",
    message: "AI auto-resolution threshold updated to 92% for Billing.",
    timestamp: "22 minutes ago",
  },
];

export const ADMIN_KPIS: AdminKpi[] = [
  {
    label: "Total Complaints",
    value: "14,280",
    sublabel: "-4.2% vs prior 30d",
    valueTone: "default",
    sublabelTone: "accent",
  },
  {
    label: "AI Resolution Rate",
    value: "68.4%",
    sublabel: "+5.1% automation",
    valueTone: "accent",
    sublabelTone: "default",
  },
  {
    label: "Pending Tickets",
    value: "342",
    sublabel: "18 nearing SLA",
    valueTone: "default",
    sublabelTone: "warning",
  },
  {
    label: "SLA Compliance",
    value: "97.2%",
    sublabel: "Target: 95.0%",
    valueTone: "default",
    sublabelTone: "accent",
  },
  {
    label: "Avg Resolution Time",
    value: "14m 20s",
    sublabel: "3m 10s faster",
    valueTone: "default",
    sublabelTone: "default",
  },
];

export const COMPLAINT_TRENDS: ComplaintTrendPoint[] = [
  { day: "Mon", totalCount: 495, aiResolvedCount: 345, totalHeight: 132, aiHeight: 92, xTotal: 65, xAi: 91, xLabel: 88 },
  { day: "Tue", totalCount: 540, aiResolvedCount: 382, totalHeight: 144, aiHeight: 102, xTotal: 145, xAi: 171, xLabel: 168 },
  { day: "Wed", totalCount: 472, aiResolvedCount: 330, totalHeight: 126, aiHeight: 88, xTotal: 225, xAi: 251, xLabel: 248 },
  { day: "Thu", totalCount: 562, aiResolvedCount: 405, totalHeight: 150, aiHeight: 108, xTotal: 305, xAi: 331, xLabel: 328 },
  { day: "Fri", totalCount: 518, aiResolvedCount: 360, totalHeight: 138, aiHeight: 96, xTotal: 385, xAi: 411, xLabel: 408 },
  { day: "Sat", totalCount: 368, aiResolvedCount: 262, totalHeight: 98, aiHeight: 70, xTotal: 465, xAi: 491, xLabel: 488 },
  { day: "Sun", totalCount: 322, aiResolvedCount: 232, totalHeight: 86, aiHeight: 62, xTotal: 545, xAi: 571, xLabel: 568 },
];

export const TICKET_CATEGORIES: TicketCategoryShare[] = [
  { label: "Billing & Refunds", percentage: 34, barClass: "bg-primary" },
  { label: "Order & Delivery", percentage: 28, barClass: "bg-accent" },
  { label: "Account & Access", percentage: 19, barClass: "bg-primary" },
  { label: "Technical Support", percentage: 12, barClass: "bg-accent" },
  { label: "Policy & General", percentage: 7, barClass: "bg-border-strong" },
];

export const EMPLOYEE_WORKLOAD: EmployeeWorkloadRow[] = [
  {
    specialist: "Priya Sharma",
    queue: "Billing & Refunds",
    activeTickets: 14,
    avgHandle: "11m 40s",
    slaRate: "98.6%",
    slaHealthy: true,
  },
  {
    specialist: "Arjun Deshmukh",
    queue: "Order & Delivery",
    activeTickets: 19,
    avgHandle: "15m 05s",
    slaRate: "94.1%",
    slaHealthy: false,
  },
  {
    specialist: "Neha Kulkarni",
    queue: "Account & Access",
    activeTickets: 11,
    avgHandle: "12m 50s",
    slaRate: "99.1%",
    slaHealthy: true,
  },
];

export const ADMIN_ACTIVITY: AdminActivityItem[] = [
  {
    id: "aa-1",
    message:
      "AI auto-resolution threshold updated to 92% confidence for Billing.",
    meta: "Vikram Rao • 22m ago",
  },
  {
    id: "aa-2",
    message: "Logistics queue spike detected (+18% volume in West region).",
    meta: "Predictive Alert • 1h ago",
  },
  {
    id: "aa-3",
    message: "Bengali language pack enabled for Customer Portal chat.",
    meta: "System • 3h ago",
  },
];
