"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  HelpCircle,
  Home,
  MessageSquare,
  Mic,
  Package,
  Receipt,
  ReceiptText,
  Truck,
  X,
} from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  fetchCustomerTickets,
  type BackendTicketStatus,
  type CustomerTicket,
} from "@/lib/api/customer";
import { clearAuthToken } from "@/lib/auth-storage";
import { Button } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { CustomerComplaintsTable } from "@/components/customer/CustomerComplaintsTable";
import { CustomerChatModal } from "@/components/customer/CustomerChatModal";
import { RaiseComplaintModal } from "@/components/customer/RaiseComplaintModal";
import {
  CUSTOMER_LANGUAGES,
  CUSTOMER_NOTIFICATIONS,
} from "@/lib/mock-customer-data";
import type {
  ComplaintStatus,
  CustomerComplaint,
  LanguageCode,
  SidebarNavItem,
} from "@/types/dashboard";

const shortcuts = [
  {
    icon: Truck,
    iconColor: "text-primary",
    title: "Track Delivery",
    description: "Check live status for active orders",
  },
  {
    icon: CreditCard,
    iconColor: "text-accent-text",
    title: "Request Refund",
    description: "Return items or dispute charges",
  },
  {
    icon: Receipt,
    iconColor: "text-primary",
    title: "Download Invoice",
    description: "Get tax receipts and billing PDFs",
  },
  {
    icon: AlertTriangle,
    iconColor: "text-accent-text",
    title: "Report an Issue",
    description: "File a new product or service complaint",
  },
];

export default function CustomerDashboardPage() {
  return (
    <AuthGuard requiredRole="customer">
      {(authUser) => (
        <CustomerDashboardContent
          user={{
            initials: getInitials(authUser.full_name),
            name: authUser.full_name,
            roleLabel: "Customer Account",
          }}
        />
      )}
    </AuthGuard>
  );
}

const ACTIVE_CHAT_TICKET_KEY = "sevasetu_active_chat_ticket_id";
const ISO_WITHOUT_TZ_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

function mapTicketStatus(status: BackendTicketStatus): ComplaintStatus {
  switch (status) {
    case "open":
    case "assigned":
    case "in_progress":
      return "In Progress";
    case "pending":
      return "Pending";
    case "resolved":
    case "closed":
      return "Resolved";
  }
}

function formatTicketDate(iso?: string | null): string {
  if (!iso) return "";
  const trimmed = iso.trim();
  if (!trimmed) return "";
  const normalized = ISO_WITHOUT_TZ_RE.test(trimmed)
    ? `${trimmed}Z`
    : trimmed;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function mapTicketToComplaint(ticket: CustomerTicket): CustomerComplaint {
  const code = ticket.ticket_code.startsWith("#")
    ? ticket.ticket_code
    : `#${ticket.ticket_code}`;
  return {
    id: ticket.id,
    ticketCode: code,
    summary: ticket.title,
    orderId: ticket.order_ref || "—",
    status: mapTicketStatus(ticket.status),
    lastUpdated: formatTicketDate(ticket.updated_at || ticket.created_at),
  };
}

function CustomerDashboardContent({
  user,
}: {
  user: { initials: string; name: string; roleLabel: string };
}) {
  const router = useRouter();
  const [activeNavId, setActiveNavId] = useState("home");
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [complaints, setComplaints] = useState<CustomerComplaint[]>([]);
  const [isLoadingTickets, setIsLoadingTickets] = useState(true);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [selectedComplaint, setSelectedComplaint] =
    useState<CustomerComplaint | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? window.sessionStorage.getItem(ACTIVE_CHAT_TICKET_KEY)
      : null
  );
  const [chatState, setChatState] = useState<{
    open: boolean;
    topic?: string;
  }>({ open: false });
  const [complaintModalOpen, setComplaintModalOpen] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<{
    id: string;
    ticketCode: string;
  } | null>(null);

  const loadTickets = useCallback(async () => {
    setIsLoadingTickets(true);
    setTicketsError(null);
    try {
      const response = await fetchCustomerTickets({ limit: 50 });
      const mapped = response.items.map(mapTicketToComplaint);
      setComplaints(mapped);
      setSelectedComplaint((prev) =>
        prev ? mapped.find((item) => item.id === prev.id) ?? null : null
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return;
      }
      setTicketsError(
        err instanceof ApiError
          ? err.message
          : "Unable to load your support tickets."
      );
    } finally {
      setIsLoadingTickets(false);
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    fetchCustomerTickets({ limit: 50 })
      .then((response) => {
        if (cancelled) return;
        const mapped = response.items.map(mapTicketToComplaint);
        setComplaints(mapped);
        setTicketsError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          router.replace("/login");
          return;
        }
        setTicketsError(
          err instanceof ApiError
            ? err.message
            : "Unable to load your support tickets."
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingTickets(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleTicketIdChange = (nextId: string | null) => {
    setActiveTicketId(nextId);
    if (typeof window !== "undefined") {
      if (nextId) {
        window.sessionStorage.setItem(ACTIVE_CHAT_TICKET_KEY, nextId);
      } else {
        window.sessionStorage.removeItem(ACTIVE_CHAT_TICKET_KEY);
      }
    }
    if (nextId && !complaints.some((item) => item.id === nextId)) {
      void loadTickets();
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: "home", label: "Home", href: "#top", icon: Home },
    {
      id: "complaints",
      label: "My Complaints",
      href: "#complaints",
      icon: ReceiptText,
      badge: complaints.length,
      badgeTone: "primary",
    },
    { id: "ai-chat", label: "AI Support Chat", href: "#ai-chat", icon: MessageSquare },
    { id: "shortcuts", label: "Orders & Billing", href: "#shortcuts", icon: Package },
    { id: "help", label: "Help Center", href: "#complaints", icon: HelpCircle },
  ];

  const handleComplaintCreated = (ticket: CustomerTicket) => {
    const mapped = mapTicketToComplaint(ticket);
    setCreatedBanner({
      id: ticket.id,
      ticketCode: mapped.ticketCode ?? ticket.ticket_code,
    });
    setSelectedComplaint(mapped);
    void loadTickets();
  };
  const handleNavSelect = (id: string) => {
    setActiveNavId(id);
    if (id === "ai-chat") {
      setChatState({ open: true });
    }
  };

  return (
    <DashboardShell
      portalTitle="Customer Portal"
      navItems={navItems}
      activeNavId={activeNavId}
      onSelectNav={handleNavSelect}
      user={user}
      notifications={CUSTOMER_NOTIFICATIONS}
      headerRight={
        <LanguageSelector
          value={language}
          options={CUSTOMER_LANGUAGES}
          onChange={setLanguage}
        />
      }
    >
      {/* Welcome Header */}
      <section
        id="top"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="font-headline text-headline-md text-dark-text">
            Welcome back, {user.name.split(" ")[0]}
          </h1>
          <p className="font-body text-body-md text-secondary-text mt-1">
            Get instant answers from our multilingual AI assistant or track your
            active support requests.
          </p>
        </div>
      </section>

      {/* Prominent AI Support Chat Entry */}
      <section
        id="ai-chat"
        className="bg-surface border border-border rounded-md p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="flex flex-col gap-2 max-w-xl">
          <div className="inline-flex items-center gap-2 self-start px-2.5 py-0.5 rounded-full bg-accent-container text-on-accent-container">
            <span
              className="w-1.5 h-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span className="font-label text-label-sm">
              24/7 Multilingual AI Assistant
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-dark-text">
            Need help with an order or complaint?
          </h2>
          <p className="font-body text-body-md text-secondary-text">
            Describe your issue by text or voice in your preferred language.
            Most billing and delivery questions are resolved in under two
            minutes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={() => setChatState({ open: true })}
          >
            <MessageSquare className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>Start AI Support Chat</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => setChatState({ open: true })}
          >
            <Mic className="h-[18px] w-[18px] text-accent-text" aria-hidden="true" />
            <span>Voice Help</span>
          </Button>
        </div>
      </section>

      {/* Order Support Shortcuts */}
      <section id="shortcuts" className="flex flex-col gap-3">
        <h2 className="font-headline text-headline-sm text-dark-text">
          Order Support Shortcuts
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {shortcuts.map(({ icon: Icon, iconColor, title, description }) => (
            <button
              key={title}
              type="button"
              onClick={() => {
                if (title === "Report an Issue") {
                  setComplaintModalOpen(true);
                } else {
                  setChatState({ open: true, topic: title });
                }
              }}
              className="text-left bg-surface border border-border rounded-md p-4 flex flex-col gap-2 hover:border-primary transition-colors duration-state-change cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <Icon className={`h-5 w-5 ${iconColor}`} aria-hidden="true" />
                <ArrowRight
                  className="h-[18px] w-[18px] text-secondary-text"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-title text-title-md text-dark-text">
                {title}
              </h3>
              <p className="font-body text-body-sm text-secondary-text">
                {description}
              </p>
            </button>
          ))}
        </div>
      </section>

      {createdBanner && (
        <div
          role="status"
          className="p-3.5 rounded-md bg-success-container text-on-success-container border border-border flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="font-body text-body-sm">
              Complaint submitted successfully — Ticket{" "}
              <span className="font-mono font-semibold">
                {createdBanner.ticketCode}
              </span>{" "}
              (ID: <span className="font-mono">{createdBanner.id}</span>)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreatedBanner(null)}
            aria-label="Dismiss confirmation"
            className="p-1 rounded hover:bg-surface/40 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Recent Complaints */}
      <CustomerComplaintsTable
        complaints={complaints}
        selectedComplaintId={selectedComplaint?.id ?? null}
        onSelectComplaint={setSelectedComplaint}
        isLoading={isLoadingTickets}
        errorMessage={ticketsError}
        onRetry={() => void loadTickets()}
      />

      {selectedComplaint && (
        <div className="bg-surface border border-border rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-label text-label-md text-dark-text">
              Selected Request: {selectedComplaint.ticketCode ?? selectedComplaint.id} ({selectedComplaint.orderId})
            </p>
            <p className="font-body text-body-sm text-secondary-text mt-0.5">
              {selectedComplaint.summary} — Status: {selectedComplaint.status}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              handleTicketIdChange(selectedComplaint.id);
              setChatState({
                open: true,
                topic: `Follow up on ${selectedComplaint.ticketCode ?? selectedComplaint.id}`,
              });
            }}
          >
            Ask AI about this request
          </Button>
        </div>
      )}

      {/* Backend-connected Customer AI Chat Modal */}
      {chatState.open && (
        <CustomerChatModal
          key={chatState.topic ?? "default"}
          open={chatState.open}
          initialTopic={chatState.topic}
          language={language}
          onLanguageChange={setLanguage}
          ticketId={activeTicketId}
          onTicketIdChange={handleTicketIdChange}
          onClose={() => setChatState({ open: false })}
        />
      )}

      {/* Raise Complaint Modal */}
      <RaiseComplaintModal
        open={complaintModalOpen}
        language={language}
        onClose={() => setComplaintModalOpen(false)}
        onCreated={handleComplaintCreated}
      />
    </DashboardShell>
  );
}
