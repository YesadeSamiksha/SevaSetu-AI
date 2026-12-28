"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CreditCard,
  HelpCircle,
  Home,
  MessageSquare,
  Mic,
  Package,
  Receipt,
  ReceiptText,
  Truck,
} from "lucide-react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getInitials } from "@/lib/api/auth";
import { Button } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { CustomerComplaintsTable } from "@/components/customer/CustomerComplaintsTable";
import { CustomerChatModal } from "@/components/customer/CustomerChatModal";
import {
  CUSTOMER_LANGUAGES,
  CUSTOMER_NOTIFICATIONS,
  INITIAL_CUSTOMER_COMPLAINTS,
} from "@/lib/mock-customer-data";
import type {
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
          userId={authUser.id}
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

const ACTIVE_CHAT_TICKET_KEY_PREFIX = "sevasetu_active_chat_ticket_id";

function CustomerDashboardContent({
  userId,
  user,
}: {
  userId: string;
  user: { initials: string; name: string; roleLabel: string };
}) {
  const storageKey = `${ACTIVE_CHAT_TICKET_KEY_PREFIX}:${userId}`;
  const [activeNavId, setActiveNavId] = useState("home");
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [complaints] = useState<CustomerComplaint[]>(
    INITIAL_CUSTOMER_COMPLAINTS
  );
  const [selectedComplaint, setSelectedComplaint] =
    useState<CustomerComplaint | null>(null);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTicketId(window.sessionStorage.getItem(storageKey));
  }, [storageKey]);

  const [chatState, setChatState] = useState<{
    open: boolean;
    topic?: string;
  }>({ open: false });

  const handleTicketIdChange = (nextId: string | null) => {
    setActiveTicketId(nextId);
    if (typeof window === "undefined") return;
    if (nextId) {
      window.sessionStorage.setItem(storageKey, nextId);
    } else {
      window.sessionStorage.removeItem(storageKey);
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
              onClick={() =>
                setChatState({ open: true, topic: title })
              }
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

      {/* Recent Complaints */}
      <CustomerComplaintsTable
        complaints={complaints}
        selectedComplaintId={selectedComplaint?.id ?? null}
        onSelectComplaint={setSelectedComplaint}
      />

      {selectedComplaint && (
        <div className="bg-surface border border-border rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-label text-label-md text-dark-text">
              Selected Request: {selectedComplaint.id} ({selectedComplaint.orderId})
            </p>
            <p className="font-body text-body-sm text-secondary-text mt-0.5">
              {selectedComplaint.summary} — Status: {selectedComplaint.status} (Mock
              demo detail)
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              setChatState({
                open: true,
                topic: `Follow up on ${selectedComplaint.id}`,
              })
            }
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
    </DashboardShell>
  );
}
