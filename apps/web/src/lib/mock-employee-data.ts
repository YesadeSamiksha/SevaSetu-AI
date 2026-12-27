import type {
  DashboardUser,
  EmployeeActivityItem,
  EmployeeTicket,
  NotificationItem,
} from "@/types/dashboard";

export const EMPLOYEE_USER: DashboardUser = {
  initials: "PS",
  name: "Priya Sharma",
  roleLabel: "Senior Support Specialist",
};

export const EMPLOYEE_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "en-1",
    message: "SLA alert: #SS-4821 has 18m remaining.",
    timestamp: "5 minutes ago",
  },
  {
    id: "en-2",
    message: "AI Copilot generated a 96% match resolution for #SS-4821.",
    timestamp: "18 minutes ago",
  },
];

export const INITIAL_EMPLOYEE_TICKETS: EmployeeTicket[] = [
  {
    id: "#SS-4821",
    title: "Duplicate invoice charge",
    customerName: "Aarav Mehta",
    languageRoute: "Hindi → English",
    detectedLanguage: "Hindi (Translated)",
    orderRef: "ORD-9102",
    category: "Billing Dispute",
    priority: "Urgent",
    slaTimer: "00:18:42",
    slaUrgent: true,
    status: "In Progress",
    aiSummary:
      "Customer reports two identical charges of $42.00 on Dec 25 for monthly plan renewal. Payment gateway logs confirm duplicate authorization ID #TX-7741.",
    suggestedPolicy: "Policy #B-12 • Duplicate Charge Refund",
    matchScore: "96% Match",
    draftLabel: "Draft Reply (Auto-translated to Hindi)",
    draftReply:
      "“Hi Aarav, we confirmed the duplicate charge of $42.00 on order ORD-9102. We have initiated an immediate refund to your original payment method, which will reflect within 2–3 business days.”",
  },
  {
    id: "#SS-4818",
    title: "Delayed courier customs clearance",
    customerName: "Kavita Nair",
    languageRoute: "English",
    detectedLanguage: "English",
    orderRef: "ORD-8944",
    category: "Logistics & Delivery",
    priority: "High",
    slaTimer: "01:45:10",
    status: "Pending",
    aiSummary:
      "Express shipment ORD-8944 has been held at regional customs hub for 36 hours due to missing recipient KYC confirmation.",
    suggestedPolicy: "Policy #L-04 • Priority Customs Hold",
    matchScore: "91% Match",
    draftLabel: "Draft Reply (English)",
    draftReply:
      "“Hi Kavita, your shipment ORD-8944 is awaiting customs KYC verification. Please confirm your delivery ID via the portal link so our logistics partner can release it today.”",
  },
  {
    id: "#SS-4815",
    title: "Workspace SSO certificate renewal",
    customerName: "Rohan Kapoor",
    languageRoute: "English",
    detectedLanguage: "English",
    orderRef: "ORD-8820",
    category: "Account & Access",
    priority: "Normal",
    slaTimer: "04:12:00",
    status: "In Progress",
    aiSummary:
      "Enterprise tenant admin requested SAML IdP metadata certificate rotation prior to Jan 2 expiry.",
    suggestedPolicy: "Policy #A-09 • SSO Certificate Rotation",
    matchScore: "89% Match",
    draftLabel: "Draft Reply (English)",
    draftReply:
      "“Hi Rohan, we have staged the new SAML metadata certificate for your workspace. Please upload the updated XML in your identity provider and confirm.”",
  },
  {
    id: "#SS-4809",
    title: "GST invoice format correction",
    customerName: "Meera Iyer",
    languageRoute: "Tamil → English",
    detectedLanguage: "Tamil (Translated)",
    orderRef: "ORD-8710",
    category: "Billing & Tax",
    priority: "Normal",
    slaTimer: "Met",
    status: "Resolved",
    aiSummary:
      "Customer requested updated corporate GSTIN on December tax invoice for order ORD-8710.",
    suggestedPolicy: "Policy #T-02 • GST Invoice Re-issue",
    matchScore: "98% Match",
    draftLabel: "Draft Reply (Auto-translated to Tamil)",
    draftReply:
      "“Hi Meera, your revised GST invoice with the updated corporate GSTIN for ORD-8710 has been generated and sent to your billing email.”",
  },
];

export const INITIAL_EMPLOYEE_ACTIVITY: EmployeeActivityItem[] = [
  {
    id: "act-1",
    type: "resolved",
    ticketId: "#SS-4809",
    description: "resolved using AI-drafted GST template.",
    actor: "By Priya Sharma",
    timestamp: "12m ago",
  },
  {
    id: "act-2",
    type: "escalated",
    ticketId: "#SS-4821",
    description: "to Urgent SLA queue.",
    actor: "Automated Rule #4",
    timestamp: "24m ago",
  },
];
