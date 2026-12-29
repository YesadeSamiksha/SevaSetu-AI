import type {
  BackendTicket,
  EmployeeTicketQueueFilter,
  EmployeeTicketSort,
} from "@/lib/api/employee";

export const PINNED_TAGS = [
  "billing",
  "refund",
  "warranty",
  "late-order",
  "escalation",
  "vip",
] as const;

export const QUICK_PHRASES = [
  "Checking your order status now.",
  "Thank you for your patience.",
  "I have initiated your refund request.",
  "Could you share your order reference?",
] as const;

export interface CannedReply {
  id: string;
  shortcut: string;
  lang: "EN" | "HI";
  title: string;
  body: string;
}

export const CANNED_REPLIES: CannedReply[] = [
  {
    id: "en-ack",
    shortcut: "ack",
    lang: "EN",
    title: "Acknowledge & Checking",
    body: "Thank you for contacting Seva Setu support. I am checking your order details now and will share an update shortly.",
  },
  {
    id: "en-refund",
    shortcut: "refund",
    lang: "EN",
    title: "Refund Processed",
    body: "Your refund has been initiated to your original payment method. Please allow 5–7 business days for it to reflect in your account.",
  },
  {
    id: "en-warranty",
    shortcut: "warranty",
    lang: "EN",
    title: "Warranty Claim Details",
    body: "To process your warranty claim, please confirm your order reference ID and share a brief description or photo of the issue.",
  },
  {
    id: "en-resolve",
    shortcut: "close",
    lang: "EN",
    title: "Confirm Resolution",
    body: "I am glad we could help resolve this for you! Please let us know if there is anything else we can assist you with.",
  },
  {
    id: "hi-ack",
    shortcut: "hi-ack",
    lang: "HI",
    title: "जाँच जारी है (HI)",
    body: "सेवा सेतु सपोर्ट से संपर्क करने के लिए धन्यवाद। मैं अभी आपके ऑर्डर की जानकारी जाँच रहा हूँ और जल्द ही अपडेट साझा करूँगा।",
  },
  {
    id: "hi-refund",
    shortcut: "hi-refund",
    lang: "HI",
    title: "रिफंड शुरू किया गया (HI)",
    body: "आपका रिफंड आपके मूल भुगतान माध्यम में शुरू कर दिया गया है। कृपया खाते में दिखने के लिए 5–7 कार्यदिवस का समय दें।",
  },
  {
    id: "hi-resolve",
    shortcut: "hi-close",
    lang: "HI",
    title: "समस्या समाधान (HI)",
    body: "हमें खुशी है कि हम आपकी समस्या का समाधान कर सके! यदि कोई और सहायता चाहिए तो कृपया बताएँ।",
  },
];

export interface SlashCommandDef {
  id: "resolve" | "pending" | "note" | "transfer" | "summarize" | "polish";
  command: string;
  label: string;
  description: string;
}

export const SLASH_COMMANDS: SlashCommandDef[] = [
  {
    id: "note",
    command: "/note",
    label: "Internal Note Mode",
    description: "Switch composer to hidden team-only note",
  },
  {
    id: "summarize",
    command: "/summarize",
    label: "Summarize to Note",
    description: "Ask AI to summarize conversation into a note",
  },
  {
    id: "polish",
    command: "/polish",
    label: "Polish Draft",
    description: "Fix grammar and clarity on current draft",
  },
  {
    id: "transfer",
    command: "/transfer",
    label: "Transfer Ticket",
    description: "Reassign ticket to a teammate or queue",
  },
  {
    id: "pending",
    command: "/pending",
    label: "Mark Pending",
    description: "Set ticket status to awaiting customer",
  },
  {
    id: "resolve",
    command: "/resolve",
    label: "Resolve Ticket",
    description: "Resolve conversation and notify customer",
  },
];

export const QUEUE_ITEMS: Array<{
  id: EmployeeTicketQueueFilter;
  label: string;
  group: "queues" | "lifecycle";
  alertWhenPositive?: boolean;
}> = [
  { id: "all_open", label: "All Open", group: "queues" },
  { id: "my", label: "My Chats", group: "queues" },
  {
    id: "unassigned",
    label: "Unassigned",
    group: "queues",
    alertWhenPositive: true,
  },
  {
    id: "priority",
    label: "Priority / SLA",
    group: "queues",
    alertWhenPositive: true,
  },
  { id: "ai", label: "AI Handled", group: "queues" },
  { id: "pending", label: "Pending", group: "lifecycle" },
  { id: "resolved", label: "Resolved / Archive", group: "lifecycle" },
];

export const SORT_OPTIONS: Array<{ value: EmployeeTicketSort; label: string }> =
  [
    { value: "oldest", label: "Oldest First" },
    { value: "priority", label: "Priority" },
    { value: "sla", label: "SLA Risk" },
    { value: "newest", label: "Newest" },
  ];

const ISO_NO_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

export function parseTimestamp(iso?: string | null): number {
  if (!iso) return 0;
  const trimmed = iso.trim();
  if (!trimmed) return 0;
  const normalized = ISO_NO_TZ.test(trimmed) ? `${trimmed}Z` : trimmed;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function formatShortTime(iso?: string | null): string {
  const ms = parseTimestamp(iso);
  if (!ms) return "";
  return new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatWaitDuration(
  iso?: string | null,
  nowMs = Date.now()
): string {
  const createdMs = parseTimestamp(iso);
  if (!createdMs) return "—";
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h`;
  const diffDays = Math.floor(diffHrs / 24);
  return `${diffDays}d`;
}

export function formatSlaRemaining(
  slaDeadline?: string | null,
  status?: BackendTicket["status"],
  nowMs = Date.now()
): { label: string; tone: "ok" | "warn" | "breach" | "done" } {
  if (status === "resolved" || status === "closed") {
    return { label: "Resolved", tone: "done" };
  }
  const deadlineMs = parseTimestamp(slaDeadline);
  if (!deadlineMs) return { label: "No SLA", tone: "ok" };

  const diffMin = Math.floor((deadlineMs - nowMs) / 60_000);
  if (diffMin < 0) {
    const overdue = Math.abs(diffMin);
    return {
      label:
        overdue >= 60
          ? `-${Math.floor(overdue / 60)}h ${overdue % 60}m`
          : `-${overdue}m`,
      tone: "breach",
    };
  }
  if (diffMin < 30) {
    return { label: `${diffMin}m left`, tone: "warn" };
  }
  if (diffMin < 60) {
    return { label: `${diffMin}m left`, tone: "ok" };
  }
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return {
    label: hrs >= 24 ? `${Math.floor(hrs / 24)}d ${hrs % 24}h` : `${hrs}h ${mins}m`,
    tone: hrs < 2 ? "warn" : "ok",
  };
}

export function priorityDotClass(priority: BackendTicket["priority"]): string {
  switch (priority) {
    case "urgent":
      return "bg-error";
    case "high":
      return "bg-warning";
    case "medium":
      return "bg-primary";
    default:
      return "bg-border-strong";
  }
}

export function priorityBadgeClass(
  priority: BackendTicket["priority"]
): string {
  switch (priority) {
    case "urgent":
      return "bg-error-container text-error border-error/25";
    case "high":
      return "bg-warning-container text-warning border-warning/25";
    case "medium":
      return "bg-primary-container text-primary border-primary/20";
    default:
      return "bg-surface-subtle text-secondary-text border-border";
  }
}

export function firstName(fullName?: string | null): string {
  if (!fullName) return "";
  return fullName.trim().split(/\s+/)[0] ?? "";
}

export function langCodeBadge(lang?: string | null): string {
  if (!lang) return "EN";
  return lang.trim().slice(0, 2).toUpperCase();
}
