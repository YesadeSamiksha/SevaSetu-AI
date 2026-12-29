"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRightLeft,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  FileText,
  Hand,
  Headset,
  History,
  Inbox,
  Keyboard,
  Lock,
  LogOut,
  MessageSquare,
  PanelLeft,
  PanelRight,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  User,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { EmployeeProfileModal } from "@/components/employee/EmployeeProfileModal";
import { DetailsCopilotPanel } from "@/components/employee/inbox/DetailsCopilotPanel";
import {
  CommandPaletteModal,
  ShortcutsModal,
} from "@/components/employee/inbox/InboxModals";
import {
  ActivityView,
  MetricsView,
} from "@/components/employee/inbox/InboxViews";
import { TransferModal } from "@/components/employee/inbox/TransferModal";
import { WordRevealText } from "@/components/employee/inbox/WordRevealText";
import {
  CANNED_REPLIES,
  QUEUE_ITEMS,
  QUICK_PHRASES,
  SLASH_COMMANDS,
  SORT_OPTIONS,
  firstName,
  formatShortTime,
  formatSlaRemaining,
  formatWaitDuration,
  langCodeBadge,
  parseTimestamp,
  priorityBadgeClass,
  priorityDotClass,
} from "@/components/employee/inbox/inbox-utils";
import { useInboxShortcuts } from "@/components/employee/inbox/useInboxShortcuts";
import {
  getInitials,
  logoutUser,
  type AuthUser,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { CustomerNotification } from "@/lib/api/customer";
import type { BackendChatMessage } from "@/lib/api/customer-chat";
import {
  claimEmployeeTicket,
  createEmployeeInternalNote,
  fetchEmployeeActivity,
  fetchEmployeeDashboardSummary,
  fetchEmployeeInternalNotes,
  fetchEmployeeNotifications,
  fetchEmployeeTeammates,
  fetchEmployeeTicketAiContext,
  fetchEmployeeTicketCounts,
  fetchEmployeeTicketMessages,
  fetchEmployeeTicketQueue,
  markEmployeeNotificationRead,
  sendEmployeeTicketReply,
  transferEmployeeTicket,
  transformEmployeeAiText,
  updateEmployeeProfile,
  updateEmployeeTicketPriority,
  updateEmployeeTicketStatus,
  updateEmployeeTicketTags,
  type AiTransformMode,
  type BackendTicket,
  type EmployeeAiContextResponse,
  type EmployeeAuditLog,
  type EmployeeDashboardSummary,
  type EmployeeInternalNote,
  type EmployeeProfileUpdatePayload,
  type EmployeeTeammate,
  type EmployeeTicketCounts,
  type EmployeeTicketQueueFilter,
  type EmployeeTicketSort,
} from "@/lib/api/employee";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

type RailView = "inbox" | "metrics" | "activity";

interface UiChatMessage extends BackendChatMessage {
  clientPending?: boolean;
  clientFailed?: boolean;
  clientError?: string;
}

type StreamEntry =
  | { kind: "message"; id: string; sortTs: number; data: UiChatMessage }
  | { kind: "note"; id: string; sortTs: number; data: EmployeeInternalNote };

const EMPTY_COUNTS: EmployeeTicketCounts = {
  all_open: 0,
  my: 0,
  unassigned: 0,
  priority: 0,
  ai: 0,
  pending: 0,
  resolved: 0,
};

const POLISH_MODES: Array<{ id: AiTransformMode; label: string }> = [
  { id: "grammar", label: "Fix Grammar" },
  { id: "polite", label: "More Polite" },
  { id: "formal", label: "More Formal" },
  { id: "rephrase", label: "Rephrase" },
  { id: "expand", label: "Expand Reply" },
];

export function EmployeeInboxWorkspace({
  initialUser,
}: {
  initialUser: AuthUser;
}) {
  const router = useRouter();
  const [profile, setProfile] = useState<AuthUser>(initialUser);
  const [railView, setRailView] = useState<RailView>("inbox");

  // Layout pane states
  const [leftPaneOpen, setLeftPaneOpen] = useState(true);
  const [rightPaneOpen, setRightPaneOpen] = useState(true);
  const [detailsTab, setDetailsTab] = useState<"details" | "copilot">("details");

  // Queue & Thread list state
  const [activeQueue, setActiveQueue] =
    useState<EmployeeTicketQueueFilter>("all_open");
  const [sortBy, setSortBy] = useState<EmployeeTicketSort>("oldest");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [counts, setCounts] = useState<EmployeeTicketCounts>(EMPTY_COUNTS);
  const [tickets, setTickets] = useState<BackendTicket[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isRefreshingList, setIsRefreshingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  // Live thread messages & internal notes
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [notes, setNotes] = useState<EmployeeInternalNote[]>([]);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [revealedTranslations, setRevealedTranslations] = useState<
    Record<string, boolean>
  >({});

  // Composer state
  const [composerMode, setComposerMode] = useState<"message" | "note">(
    "message"
  );
  const [draftText, setDraftText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [polishMenuOpen, setPolishMenuOpen] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [aiDraftText, setAiDraftText] = useState<string | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [isUpdatingMeta, setIsUpdatingMeta] = useState(false);
  const [isUpdatingTags, setIsUpdatingTags] = useState(false);

  // AI Copilot context
  const [aiContext, setAiContext] = useState<EmployeeAiContextResponse | null>(
    null
  );
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Teammates, Metrics, Activity, Notifications
  const [teammates, setTeammates] = useState<EmployeeTeammate[]>([]);
  const [isLoadingTeammates, setIsLoadingTeammates] = useState(false);
  const [summary, setSummary] = useState<EmployeeDashboardSummary | null>(null);
  const [isLoadingMetrics, setIsLoadingMetrics] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [activity, setActivity] = useState<EmployeeAuditLog[]>([]);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<CustomerNotification[]>(
    []
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const [isTogglingAvailability, setIsTogglingAvailability] = useState(false);

  // Modals
  const [transferOpen, setTransferOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Live ticking clock for SLA / wait timers
  const [nowMs, setNowMs] = useState(() => Date.now());

  const composerRef = useRef<HTMLTextAreaElement>(null);
  const streamEndRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const polishMenuRef = useRef<HTMLDivElement>(null);
  const selectedIdRef = useRef<string | null>(null);
  const localMsgCounterRef = useRef(0);
  const prevThreadCountRef = useRef(0);

  selectedIdRef.current = selectedTicketId;

  const handleAuthError = useCallback(
    (err: unknown, fallback: string): string | null => {
      if (err instanceof ApiError && err.status === 401) {
        clearAuthToken();
        router.replace("/login");
        return null;
      }
      return err instanceof ApiError ? err.message : fallback;
    },
    [router]
  );

  // Live timer tick every 30s
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Debounce search input
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(searchInput), 250);
    return () => clearTimeout(id);
  }, [searchInput]);

  // Close popovers on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (
        polishMenuRef.current &&
        !polishMenuRef.current.contains(e.target as Node)
      ) {
        setPolishMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const loadCounts = useCallback(async () => {
    try {
      const res = await fetchEmployeeTicketCounts();
      setCounts(res);
    } catch (err) {
      handleAuthError(err, "");
    }
  }, [handleAuthError]);

  const loadTickets = useCallback(
    async (quiet = false) => {
      if (!quiet) setIsRefreshingList(true);
      try {
        const res = await fetchEmployeeTicketQueue({
          queue: activeQueue,
          sort: sortBy,
          search: debouncedSearch,
          limit: 50,
        });
        setTickets(res.items);
        setListError(null);
        setSelectedTicketId((curr) =>
          curr && res.items.some((t) => t.id === curr)
            ? curr
            : res.items[0]?.id ?? null
        );
      } catch (err) {
        const msg = handleAuthError(err, "Unable to load tickets queue.");
        if (msg) setListError(msg);
      } finally {
        setIsLoadingList(false);
        setIsRefreshingList(false);
      }
    },
    [activeQueue, debouncedSearch, handleAuthError, sortBy]
  );

  const loadMessages = useCallback(
    async (ticketId: string) => {
      try {
        const serverMsgs = await fetchEmployeeTicketMessages(ticketId);
        if (selectedIdRef.current !== ticketId) return;
        setMessagesError(null);
        setMessages((prev) => {
          const pendingOrFailed = prev.filter(
            (m) =>
              (m.clientPending || m.clientFailed) &&
              !serverMsgs.some(
                (sm) =>
                  sm.original_text === m.original_text &&
                  sm.sender_role === m.sender_role
              )
          );
          return [...serverMsgs, ...pendingOrFailed];
        });
      } catch (err) {
        if (selectedIdRef.current !== ticketId) return;
        const msg = handleAuthError(
          err,
          "Unable to load messages for this conversation."
        );
        if (msg) setMessagesError(msg);
      }
    },
    [handleAuthError]
  );

  const loadNotes = useCallback(
    async (ticketId: string) => {
      try {
        const serverNotes = await fetchEmployeeInternalNotes(ticketId);
        if (selectedIdRef.current !== ticketId) return;
        setNotesError(null);
        setNotes(serverNotes);
      } catch (err) {
        if (selectedIdRef.current !== ticketId) return;
        if (err instanceof ApiError && err.status === 403) {
          setNotesError(
            "Claim or take over this ticket to view and add internal notes."
          );
        } else {
          const msg = handleAuthError(err, "Unable to load internal notes.");
          if (msg) setNotesError(msg);
        }
      }
    },
    [handleAuthError]
  );

  const loadAiContext = useCallback(
    async (ticketId: string) => {
      setIsLoadingAi(true);
      setAiError(null);
      try {
        const ctx = await fetchEmployeeTicketAiContext(ticketId, true);
        if (selectedIdRef.current !== ticketId) return;
        setAiContext(ctx);
        const suggested =
          ctx.copilot_suggestion?.suggested_response ||
          ctx.suggested_response ||
          null;
        if (suggested?.trim()) {
          setAiDraftText(suggested.trim());
        }
      } catch (err) {
        if (selectedIdRef.current !== ticketId) return;
        const msg = handleAuthError(err, "AI Copilot is currently unavailable.");
        if (msg) setAiError(msg);
      } finally {
        if (selectedIdRef.current === ticketId) setIsLoadingAi(false);
      }
    },
    [handleAuthError]
  );

  const loadNotifications = useCallback(async () => {
    try {
      const list = await fetchEmployeeNotifications();
      setNotifications(list);
    } catch {
      // Quietly retry on next poll
    }
  }, []);

  const loadTeammates = useCallback(async () => {
    setIsLoadingTeammates(true);
    try {
      const list = await fetchEmployeeTeammates();
      setTeammates(list);
    } catch (err) {
      const msg = handleAuthError(err, "Unable to load teammates.");
      if (msg) toast.error(msg);
    } finally {
      setIsLoadingTeammates(false);
    }
  }, [handleAuthError]);

  const loadMetrics = useCallback(async () => {
    setIsLoadingMetrics(true);
    setMetricsError(null);
    try {
      const res = await fetchEmployeeDashboardSummary();
      setSummary(res);
    } catch (err) {
      const msg = handleAuthError(err, "Unable to load workspace metrics.");
      if (msg) setMetricsError(msg);
    } finally {
      setIsLoadingMetrics(false);
    }
  }, [handleAuthError]);

  const loadActivity = useCallback(async () => {
    setIsLoadingActivity(true);
    setActivityError(null);
    try {
      const res = await fetchEmployeeActivity(40);
      setActivity(res);
    } catch (err) {
      const msg = handleAuthError(err, "Unable to load activity log.");
      if (msg) setActivityError(msg);
    } finally {
      setIsLoadingActivity(false);
    }
  }, [handleAuthError]);

  // Initial & filter-driven load for tickets + counts + notifications
  useEffect(() => {
    void loadTickets(false);
    void loadCounts();
    const interval = setInterval(() => {
      void loadTickets(true);
      void loadCounts();
    }, 6000);
    return () => clearInterval(interval);
  }, [loadCounts, loadTickets]);

  useEffect(() => {
    void loadNotifications();
    const interval = setInterval(() => void loadNotifications(), 15_000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  // Load thread messages + notes + poll every 3.5s when a ticket is selected
  useEffect(() => {
    if (!selectedTicketId) {
      setMessages([]);
      setNotes([]);
      setAiContext(null);
      setAiDraftText(null);
      setMessagesError(null);
      setNotesError(null);
      return;
    }

    setMessages([]);
    setNotes([]);
    setAiContext(null);
    setAiDraftText(null);
    setMessagesError(null);
    setNotesError(null);
    setAiError(null);
    setIsLoadingThread(true);
    prevThreadCountRef.current = 0;

    void Promise.all([
      loadMessages(selectedTicketId),
      loadNotes(selectedTicketId),
    ]).finally(() => {
      if (selectedIdRef.current === selectedTicketId) {
        setIsLoadingThread(false);
      }
    });

    const poll = setInterval(() => {
      void loadMessages(selectedTicketId);
      void loadNotes(selectedTicketId);
    }, 3500);

    return () => clearInterval(poll);
  }, [loadMessages, loadNotes, selectedTicketId]);

  // Lazy load AI context when switching to AI Copilot tab
  useEffect(() => {
    if (
      rightPaneOpen &&
      detailsTab === "copilot" &&
      selectedTicketId &&
      !aiContext &&
      !isLoadingAi &&
      !aiError
    ) {
      void loadAiContext(selectedTicketId);
    }
  }, [
    aiContext,
    aiError,
    detailsTab,
    isLoadingAi,
    loadAiContext,
    rightPaneOpen,
    selectedTicketId,
  ]);

  // Load metrics/activity when rail view changes
  useEffect(() => {
    if (railView === "metrics") void loadMetrics();
    if (railView === "activity") void loadActivity();
  }, [loadActivity, loadMetrics, railView]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [selectedTicketId, tickets]
  );

  // Merge messages and internal notes chronologically
  const streamEntries = useMemo<StreamEntry[]>(() => {
    const entries: StreamEntry[] = [];
    for (const msg of messages) {
      entries.push({
        kind: "message",
        id: `m-${msg.id}`,
        sortTs: parseTimestamp(msg.created_at) || Date.now(),
        data: msg,
      });
    }
    for (const note of notes) {
      entries.push({
        kind: "note",
        id: `n-${note.id}`,
        sortTs: parseTimestamp(note.created_at) || Date.now(),
        data: note,
      });
    }
    entries.sort((a, b) => a.sortTs - b.sortTs);
    return entries;
  }, [messages, notes]);

  // Scroll to bottom when new messages/notes arrive
  useEffect(() => {
    if (streamEntries.length > prevThreadCountRef.current) {
      streamEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevThreadCountRef.current = streamEntries.length;
  }, [streamEntries.length]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  // Slash & Canned popover matching
  const slashFilter = useMemo(() => {
    if (composerMode !== "message") return null;
    if (!draftText.startsWith("/")) return null;
    if (draftText.includes(" ")) return null;
    return draftText.slice(1).toLowerCase();
  }, [composerMode, draftText]);

  const cannedFilter = useMemo(() => {
    if (composerMode !== "message") return null;
    const match = draftText.match(/(?:^|\s)#([^\s]*)$/);
    return match ? match[1].toLowerCase() : null;
  }, [composerMode, draftText]);

  const matchingSlash = useMemo(() => {
    if (slashFilter === null) return [];
    return SLASH_COMMANDS.filter(
      (cmd) =>
        cmd.command.slice(1).includes(slashFilter) ||
        cmd.label.toLowerCase().includes(slashFilter)
    );
  }, [slashFilter]);

  const matchingCanned = useMemo(() => {
    if (cannedFilter === null) return [];
    return CANNED_REPLIES.filter(
      (tpl) =>
        tpl.shortcut.toLowerCase().includes(cannedFilter) ||
        tpl.title.toLowerCase().includes(cannedFilter) ||
        tpl.lang.toLowerCase().includes(cannedFilter)
    );
  }, [cannedFilter]);

  // Keyboard navigation helpers
  const stepThread = useCallback(
    (delta: 1 | -1) => {
      if (tickets.length === 0) return;
      const idx = tickets.findIndex((t) => t.id === selectedTicketId);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + tickets.length) % tickets.length;
      setSelectedTicketId(tickets[nextIdx].id);
      setRailView("inbox");
    },
    [selectedTicketId, tickets]
  );

  useInboxShortcuts({
    onOpenCommandPalette: () => setCommandOpen(true),
    onToggleLeftPane: () => setLeftPaneOpen((prev) => !prev),
    onToggleRightPane: () => setRightPaneOpen((prev) => !prev),
    onNextThread: () => stepThread(1),
    onPrevThread: () => stepThread(-1),
    onToggleNoteMode: () => {
      setComposerMode((prev) => (prev === "message" ? "note" : "message"));
      setTimeout(() => composerRef.current?.focus(), 20);
    },
    onFocusComposer: () => composerRef.current?.focus(),
    onOpenShortcuts: () => setShortcutsOpen(true),
    onEscape: () => {
      setCommandOpen(false);
      setShortcutsOpen(false);
      setTransferOpen(false);
      setNotifOpen(false);
      setPolishMenuOpen(false);
    },
  });

  // Patch ticket locally helper
  const patchTicketLocal = useCallback((updated: BackendTicket) => {
    setTickets((prev) =>
      prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t))
    );
  }, []);

  // Actions
  const handleToggleAvailability = async () => {
    if (isTogglingAvailability) return;
    const prevVal = profile.is_available ?? true;
    const nextVal = !prevVal;
    setProfile((p) => ({ ...p, is_available: nextVal }));
    setIsTogglingAvailability(true);
    try {
      const updated = await updateEmployeeProfile({ is_available: nextVal });
      setProfile(updated);
      toast.success(
        nextVal
          ? "You are now accepting chats"
          : "Paused automatic chat assignment"
      );
    } catch (err) {
      setProfile((p) => ({ ...p, is_available: prevVal }));
      const msg = handleAuthError(err, "Could not update availability.");
      if (msg) toast.error(msg);
    } finally {
      setIsTogglingAvailability(false);
    }
  };

  const handleSignOut = async () => {
    const token = getAuthToken();
    try {
      if (token) await logoutUser(token);
    } catch {
      // Clear local session regardless
    } finally {
      clearAuthToken();
      router.replace("/login");
    }
  };

  const handleClaimTicket = async () => {
    if (!selectedTicket || isClaiming) return;
    setIsClaiming(true);
    try {
      const updated = await claimEmployeeTicket(selectedTicket.id);
      patchTicketLocal(updated);
      toast.success(`You claimed ${updated.ticket_code}`);
      void loadCounts();
      void loadNotes(updated.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(
          err.message ||
            "This ticket is already claimed by another specialist."
        );
        void loadTickets(true);
      } else {
        const msg = handleAuthError(err, "Could not claim ticket.");
        if (msg) toast.error(msg);
      }
    } finally {
      setIsClaiming(false);
    }
  };

  const handleTransferConfirm = async (
    targetEmployeeId: string | null,
    noteText?: string
  ): Promise<string | null> => {
    if (!selectedTicket) return "No ticket selected.";
    try {
      const updated = await transferEmployeeTicket(selectedTicket.id, {
        target_employee_id: targetEmployeeId,
        note_text: noteText,
      });
      patchTicketLocal(updated);
      toast.success(
        targetEmployeeId
          ? `Transferred ${updated.ticket_code}`
          : `Returned ${updated.ticket_code} to Unassigned Queue`
      );
      void loadCounts();
      void loadTickets(true);
      void loadNotes(updated.id);
      return null;
    } catch (err) {
      return handleAuthError(err, "Transfer failed.");
    }
  };

  const handlePriorityChange = async (priority: BackendTicket["priority"]) => {
    if (!selectedTicket || isUpdatingMeta) return;
    setIsUpdatingMeta(true);
    try {
      const updated = await updateEmployeeTicketPriority(
        selectedTicket.id,
        priority
      );
      patchTicketLocal(updated);
      toast.success(`Priority set to ${priority}`);
      void loadCounts();
    } catch (err) {
      const msg = handleAuthError(err, "Could not update priority.");
      if (msg) toast.error(msg);
    } finally {
      setIsUpdatingMeta(false);
    }
  };

  const handleStatusChange = async (status: BackendTicket["status"]) => {
    if (!selectedTicket || isUpdatingMeta) return;
    setIsUpdatingMeta(true);
    try {
      const updated = await updateEmployeeTicketStatus(
        selectedTicket.id,
        status
      );
      patchTicketLocal(updated);
      toast.success(
        status === "resolved"
          ? `Resolved ${updated.ticket_code} — customer notified`
          : `Status updated to ${status.replace("_", " ")}`
      );
      void loadCounts();
      void loadTickets(true);
    } catch (err) {
      const msg = handleAuthError(err, "Could not update status.");
      if (msg) toast.error(msg);
    } finally {
      setIsUpdatingMeta(false);
    }
  };

  const handleUpdateTags = async (nextTags: string[]) => {
    if (!selectedTicket || isUpdatingTags) return;
    setIsUpdatingTags(true);
    const prevTags = selectedTicket.tags ?? [];
    patchTicketLocal({ ...selectedTicket, tags: nextTags });
    try {
      const updated = await updateEmployeeTicketTags(
        selectedTicket.id,
        nextTags
      );
      patchTicketLocal(updated);
    } catch (err) {
      patchTicketLocal({ ...selectedTicket, tags: prevTags });
      const msg = handleAuthError(err, "Could not update tags.");
      if (msg) toast.error(msg);
    } finally {
      setIsUpdatingTags(false);
    }
  };

  const handleToggleTag = (tag: string) => {
    if (!selectedTicket) return;
    const current = selectedTicket.tags ?? [];
    const next = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag];
    void handleUpdateTags(next);
  };

  const handleAddCustomTag = (tag: string) => {
    if (!selectedTicket) return;
    const current = selectedTicket.tags ?? [];
    if (current.includes(tag)) return;
    void handleUpdateTags([...current, tag]);
  };

  const handlePolishText = async (mode: AiTransformMode) => {
    if (!draftText.trim() || isPolishing) return;
    setPolishMenuOpen(false);
    setIsPolishing(true);
    try {
      const res = await transformEmployeeAiText({
        text: draftText.trim(),
        mode,
        ticket_id: selectedTicket?.id,
      });
      if (res.result_text?.trim()) {
        setDraftText(res.result_text.trim());
        toast.success(`Draft updated (${mode})`);
      }
    } catch (err) {
      const msg = handleAuthError(err, "AI polish unavailable.");
      if (msg) toast.error(msg);
    } finally {
      setIsPolishing(false);
    }
  };

  const handleSummarizeToNote = async () => {
    if (!selectedTicket || isSummarizing) return;
    setIsSummarizing(true);
    try {
      const transcript = messages
        .slice(-20)
        .map((m) => `${m.sender_role.toUpperCase()}: ${m.original_text}`)
        .join("\n");
      const res = await transformEmployeeAiText({
        text: transcript || selectedTicket.description || selectedTicket.title,
        mode: "summarize_to_note",
        ticket_id: selectedTicket.id,
      });
      if (res.result_text?.trim()) {
        setComposerMode("note");
        setDraftText(res.result_text.trim());
        composerRef.current?.focus();
        toast.success("AI summary loaded into internal note composer");
      }
    } catch (err) {
      const msg = handleAuthError(err, "Could not summarize conversation.");
      if (msg) toast.error(msg);
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleRunSlashCommand = (
    cmdId: (typeof SLASH_COMMANDS)[number]["id"]
  ) => {
    setDraftText("");
    switch (cmdId) {
      case "note":
        setComposerMode("note");
        composerRef.current?.focus();
        break;
      case "summarize":
        void handleSummarizeToNote();
        break;
      case "polish":
        setPolishMenuOpen(true);
        break;
      case "transfer":
        setTransferOpen(true);
        void loadTeammates();
        break;
      case "pending":
        void handleStatusChange("pending");
        break;
      case "resolve":
        void handleStatusChange("resolved");
        break;
    }
  };

  const handleInsertCanned = (body: string) => {
    setDraftText((prev) => prev.replace(/(?:^|\s)#[^\s]*$/, "").trim()
      ? `${prev.replace(/(?:^|\s)#[^\s]*$/, "").trim()} ${body}`
      : body
    );
    composerRef.current?.focus();
  };

  const sendPublicMessage = async (text: string, retryTempId?: string) => {
    if (!selectedTicket) return;
    const ticketId = selectedTicket.id;

    let tempId = retryTempId;
    if (!tempId) {
      localMsgCounterRef.current += 1;
      tempId = `opt-${Date.now()}-${localMsgCounterRef.current}`;
      const optimistic: UiChatMessage = {
        id: tempId,
        ticket_id: ticketId,
        sender_role: "employee",
        sender_id: profile.id,
        original_text: text,
        translated_text: null,
        language: profile.preferred_language || "en",
        channel: "chat",
        created_at: new Date().toISOString(),
        clientPending: true,
      };
      setMessages((prev) => [...prev, optimistic]);
      setDraftText("");
    } else {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId
            ? { ...m, clientPending: true, clientFailed: false, clientError: undefined }
            : m
        )
      );
    }

    setIsSending(true);
    try {
      const saved = await sendEmployeeTicketReply(ticketId, text);
      if (selectedIdRef.current === ticketId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? saved : m))
        );
      }
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                last_message_preview: saved.original_text,
                last_message_sender: "employee",
                assigned_employee_id: t.assigned_employee_id || profile.id,
                assigned_employee_name:
                  t.assigned_employee_name || profile.full_name,
              }
            : t
        )
      );
      void loadCounts();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 409)) {
        void loadTickets(true);
      }
      const errMsg =
        err instanceof ApiError && err.status === 409
          ? err.message || "Another specialist owns this ticket. Transfer it to reassign."
          : handleAuthError(err, "Message failed to send.") ?? "Failed to send.";
      if (selectedIdRef.current === ticketId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId
              ? {
                  ...m,
                  clientPending: false,
                  clientFailed: true,
                  clientError: errMsg,
                }
              : m
          )
        );
      }
      toast.error(errMsg);
    } finally {
      setIsSending(false);
    }
  };

  const handleComposerSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = draftText.trim();
    if (!text || !selectedTicket) return;

    if (composerMode === "note") {
      setIsSending(true);
      try {
        const created = await createEmployeeInternalNote(
          selectedTicket.id,
          text
        );
        setDraftText("");
        setNotes((prev) => [...prev, created]);
        toast.success("Internal note saved");
      } catch (err) {
        const msg = handleAuthError(err, "Could not save internal note.");
        if (msg) toast.error(msg);
      } finally {
        setIsSending(false);
      }
      return;
    }

    await sendPublicMessage(text);
  };

  const handleComposerKeyDown = (
    e: ReactKeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleComposerSubmit();
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    try {
      await markEmployeeNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch {
      // Ignore
    }
  };

  const handleSaveProfile = async (
    payload: EmployeeProfileUpdatePayload
  ): Promise<string | null> => {
    try {
      const updated = await updateEmployeeProfile(payload);
      setProfile(updated);
      toast.success("Routing profile updated");
      return null;
    } catch (err) {
      return handleAuthError(err, "Unable to update profile.");
    }
  };

  const isNoteMode = composerMode === "note";
  const isUnassigned =
    selectedTicket != null && !selectedTicket.assigned_employee_id;
  const isOwnedByPeer =
    selectedTicket != null &&
    Boolean(selectedTicket.assigned_employee_id) &&
    selectedTicket.assigned_employee_id !== profile.id;
  const canResolve =
    selectedTicket != null &&
    selectedTicket.status !== "resolved" &&
    selectedTicket.status !== "closed";

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-dvh w-full flex flex-col overflow-hidden bg-background text-dark-text">
        {/* SLIM TOP BAR (52px) */}
        <header className="h-[52px] shrink-0 px-3 sm:px-4 bg-surface border-b border-border flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={26} />
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-headline font-semibold text-[15px] text-dark-text truncate">
                Seva Setu
              </span>
              <span className="hidden sm:inline-block h-4 w-px bg-border" />
              <span className="hidden sm:inline-block font-label text-label-md text-secondary-text">
                Shared Inbox
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Ctrl+K Search trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="hidden md:inline-flex items-center gap-2 px-2.5 py-1.5 rounded border border-border bg-background hover:border-primary/50 text-secondary-text hover:text-dark-text font-body text-[12px] transition-colors cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Search tickets &amp; commands…</span>
              <kbd className="px-1 py-0.5 rounded bg-surface border border-border font-mono text-[10px] text-secondary-text">
                Ctrl+K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search tickets"
              className="md:hidden p-1.5 rounded border border-border bg-background text-secondary-text hover:text-dark-text cursor-pointer"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Accepting Chats Toggle */}
            <button
              type="button"
              disabled={isTogglingAvailability}
              onClick={() => void handleToggleAvailability()}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-label text-[11px] transition-colors cursor-pointer disabled:opacity-60 ${
                profile.is_available ?? true
                  ? "bg-accent-container text-accent-text border-accent/30"
                  : "bg-surface-subtle text-secondary-text border-border"
              }`}
              title="Toggle availability for automatic ticket routing"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  profile.is_available ?? true
                    ? "bg-accent"
                    : "bg-border-strong"
                }`}
              />
              <span className="hidden sm:inline">
                {profile.is_available ?? true ? "Accepting Chats" : "Away"}
              </span>
            </button>

            {/* Notification Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative p-1.5 rounded border border-border bg-background hover:border-primary/40 text-secondary-text hover:text-dark-text cursor-pointer"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-error text-on-error font-mono text-[10px] flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-full mt-2 w-80 bg-surface border border-border rounded-md shadow-xl overflow-hidden z-40"
                  >
                    <div className="px-3 py-2 border-b border-border bg-background flex items-center justify-between">
                      <span className="font-label text-label-md text-dark-text">
                        Notifications
                      </span>
                      <span className="font-mono text-[11px] text-secondary-text tabular-nums">
                        {unreadCount} unread
                      </span>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-border">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-center font-body text-body-sm text-secondary-text">
                          You are all caught up.
                        </p>
                      ) : (
                        notifications.slice(0, 15).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => void handleMarkNotifRead(n.id)}
                            className={`w-full text-left px-3 py-2.5 flex flex-col gap-0.5 hover:bg-background cursor-pointer ${
                              !n.is_read ? "bg-primary-container/25" : ""
                            }`}
                          >
                            <p className="font-body text-[12px] text-dark-text leading-snug">
                              {n.message}
                            </p>
                            <span className="font-mono text-[10px] text-secondary-text">
                              {formatShortTime(n.created_at)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Agent Avatar (Profile Modal) */}
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              title={`${profile.full_name} — Routing Profile`}
              className="flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full border border-border bg-background hover:border-primary/50 cursor-pointer"
            >
              <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-label text-[10px] flex items-center justify-center">
                {getInitials(profile.full_name)}
              </span>
              <span className="hidden lg:inline font-label text-[12px] text-dark-text max-w-[100px] truncate">
                {firstName(profile.full_name)}
              </span>
            </button>

            {/* Sign out */}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              title="Sign out"
              className="p-1.5 rounded border border-border bg-background hover:border-error/40 hover:text-error text-secondary-text cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* 5-COLUMN WORKSPACE BODY */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* COL 1 — ICON RAIL (56px) */}
          <nav
            aria-label="Workspace views"
            className="w-[56px] shrink-0 bg-surface border-r border-border flex flex-col items-center justify-between py-2.5 select-none"
          >
            <div className="flex flex-col items-center gap-1.5">
              {(
                [
                  { id: "inbox", label: "Inbox", icon: MessageSquare },
                  { id: "metrics", label: "Metrics", icon: BarChart3 },
                  { id: "activity", label: "Activity", icon: History },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = railView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRailView(item.id)}
                    title={item.label}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    className={`relative w-10 h-10 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      active
                        ? "bg-primary-container text-primary"
                        : "text-secondary-text hover:bg-surface-subtle hover:text-dark-text"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    {item.id === "inbox" && counts.unassigned > 0 && (
                      <span
                        className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-error"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                title="Keyboard Shortcuts (?)"
                aria-label="Keyboard Shortcuts"
                className="w-10 h-10 rounded-md flex items-center justify-center text-secondary-text hover:bg-surface-subtle hover:text-dark-text cursor-pointer"
              >
                <Keyboard className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                title="Routing Profile"
                aria-label="Routing Profile"
                className="w-10 h-10 rounded-md flex items-center justify-center text-secondary-text hover:bg-surface-subtle hover:text-dark-text cursor-pointer"
              >
                <User className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </div>
          </nav>

          {/* Main Content Area switched by Icon Rail */}
          {railView === "metrics" ? (
            <MetricsView
              summary={summary}
              isLoading={isLoadingMetrics}
              error={metricsError}
              onRefresh={() => void loadMetrics()}
            />
          ) : railView === "activity" ? (
            <ActivityView
              items={activity}
              isLoading={isLoadingActivity}
              error={activityError}
              onRefresh={() => void loadActivity()}
            />
          ) : (
            <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
              {/* COL 2 — COLLAPSIBLE QUEUE SIDEBAR (220px) */}
              <motion.aside
                initial={false}
                animate={{
                  width: leftPaneOpen ? 220 : 0,
                  opacity: leftPaneOpen ? 1 : 0,
                }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="shrink-0 overflow-hidden border-r border-border bg-surface hidden md:block"
              >
                <div className="w-[220px] h-full flex flex-col p-3 gap-5 overflow-y-auto">
                  {(["queues", "lifecycle"] as const).map((group) => (
                    <div key={group} className="flex flex-col gap-1">
                      <p className="px-2.5 pb-1 font-label text-[10px] uppercase tracking-wider text-secondary-text">
                        {group === "queues" ? "Queues" : "Lifecycle"}
                      </p>
                      {QUEUE_ITEMS.filter((q) => q.group === group).map(
                        (item) => {
                          const active = activeQueue === item.id;
                          const count =
                            counts[
                              item.id as keyof EmployeeTicketCounts
                            ] ?? 0;
                          const showRedDot =
                            Boolean(item.alertWhenPositive) && count > 0;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setActiveQueue(item.id)}
                              className={`relative px-2.5 py-2 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                active
                                  ? "text-primary font-label"
                                  : "text-dark-text hover:bg-background font-body"
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="active-queue-pill"
                                  className="absolute inset-0 rounded-md bg-primary-container"
                                  transition={{
                                    type: "spring",
                                    stiffness: 460,
                                    damping: 36,
                                  }}
                                />
                              )}
                              <span className="relative z-10 flex items-center gap-2 text-[13px] truncate">
                                <Inbox
                                  className="h-3.5 w-3.5 shrink-0 opacity-80"
                                  aria-hidden="true"
                                />
                                <span className="truncate">{item.label}</span>
                              </span>
                              <span className="relative z-10 flex items-center gap-1.5 shrink-0">
                                {showRedDot && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-error"
                                    aria-hidden="true"
                                  />
                                )}
                                <span
                                  className={`font-mono text-[11px] tabular-nums ${
                                    active
                                      ? "text-primary"
                                      : "text-secondary-text"
                                  }`}
                                >
                                  {count}
                                </span>
                              </span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  ))}
                </div>
              </motion.aside>

              {/* COL 3 — THREAD LIST (310px) */}
              <section
                aria-label="Conversation threads"
                className="w-[310px] max-w-[42vw] shrink-0 h-full bg-surface border-r border-border flex flex-col min-h-0"
              >
                <div className="p-2.5 border-b border-border flex flex-col gap-2 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLeftPaneOpen((prev) => !prev)}
                      title="Toggle queues ([)"
                      aria-label="Toggle queues sidebar"
                      className="hidden md:flex h-8 w-8 items-center justify-center rounded border border-border bg-background hover:border-primary/40 text-secondary-text hover:text-dark-text cursor-pointer shrink-0"
                    >
                      <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <div className="relative flex-1 min-w-0">
                      <Search
                        className="h-3.5 w-3.5 text-secondary-text absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Filter queue…"
                        className="w-full h-8 pl-8 pr-2.5 rounded border border-border bg-background text-[12px] text-dark-text placeholder:text-secondary-text focus:border-primary focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void loadTickets(false);
                        void loadCounts();
                      }}
                      title="Refresh queue"
                      aria-label="Refresh queue"
                      className="h-8 w-8 flex items-center justify-center rounded border border-border bg-background hover:border-primary/40 text-secondary-text hover:text-dark-text cursor-pointer shrink-0"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          isRefreshingList ? "animate-spin" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[11px] text-secondary-text truncate">
                      {QUEUE_ITEMS.find((q) => q.id === activeQueue)?.label ??
                        "Queue"}{" "}
                      <span className="font-mono tabular-nums">
                        ({tickets.length})
                      </span>
                    </span>
                    <select
                      aria-label="Sort threads"
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as EmployeeTicketSort)
                      }
                      className="h-7 px-2 rounded border border-border bg-background font-label text-[11px] text-dark-text focus:border-primary focus:outline-none cursor-pointer"
                    >
                      {SORT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-border">
                  {listError ? (
                    <div className="p-4 flex flex-col gap-2 text-center">
                      <p className="font-body text-[12px] text-error">
                        {listError}
                      </p>
                      <button
                        type="button"
                        onClick={() => void loadTickets(false)}
                        className="self-center px-3 py-1 rounded border border-border bg-background font-label text-[11px] text-dark-text cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  ) : isLoadingList ? (
                    <div className="p-3 flex flex-col gap-2.5">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <div
                          key={i}
                          className="h-[68px] rounded skeleton-shimmer"
                        />
                      ))}
                    </div>
                  ) : tickets.length === 0 ? (
                    <div className="p-8 text-center flex flex-col items-center gap-2">
                      <Inbox
                        className="h-6 w-6 text-border-strong"
                        aria-hidden="true"
                      />
                      <p className="font-title text-[14px] text-dark-text">
                        Queue is clear
                      </p>
                      <p className="font-body text-[12px] text-secondary-text">
                        No tickets match this filter right now.
                      </p>
                    </div>
                  ) : (
                    tickets.map((t) => {
                      const active = t.id === selectedTicketId;
                      const wait = formatWaitDuration(
                        t.updated_at || t.created_at,
                        nowMs
                      );
                      const sla = formatSlaRemaining(
                        t.sla_deadline,
                        t.status,
                        nowMs
                      );
                      const ownerLabel = !t.assigned_employee_id
                        ? "Unassigned"
                        : t.assigned_employee_id === profile.id
                        ? "You"
                        : firstName(t.assigned_employee_name) || "Teammate";

                      return (
                        <motion.button
                          key={t.id}
                          type="button"
                          whileHover={{ backgroundColor: "rgba(239,239,255,0.45)" }}
                          transition={{ duration: 0.12 }}
                          onClick={() => setSelectedTicketId(t.id)}
                          className={`relative w-full text-left px-3 py-2.5 flex flex-col gap-1 cursor-pointer transition-colors ${
                            active
                              ? "bg-primary-container/60"
                              : "bg-surface"
                          }`}
                        >
                          {active && (
                            <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-primary" />
                          )}
                          {/* Row 1: Customer Name + code + wait/SLA timer */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${priorityDotClass(
                                  t.priority
                                )}`}
                                title={`Priority: ${t.priority}`}
                              />
                              <span className="font-label text-[13px] text-dark-text truncate">
                                {t.customer_name || "Customer"}
                              </span>
                            </div>
                            <span
                              className={`font-mono text-[10px] tabular-nums shrink-0 ${
                                sla.tone === "breach"
                                  ? "text-error"
                                  : sla.tone === "warn"
                                  ? "text-warning"
                                  : "text-secondary-text"
                              }`}
                              title={`SLA: ${sla.label}`}
                            >
                              {wait}
                            </span>
                          </div>

                          {/* Row 2: Last message preview */}
                          <p className="font-body text-[12px] text-secondary-text truncate">
                            {t.last_message_preview || t.title}
                          </p>

                          {/* Meta chips */}
                          <div className="flex items-center justify-between gap-1.5 pt-0.5">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="font-mono text-[10px] text-primary shrink-0">
                                {t.ticket_code}
                              </span>
                              <span className="px-1 py-px rounded bg-background border border-border font-mono text-[9px] text-secondary-text shrink-0">
                                {langCodeBadge(t.detected_language)}
                              </span>
                            </div>
                            <span
                              className={`px-1.5 py-px rounded font-label text-[10px] truncate max-w-[92px] ${
                                !t.assigned_employee_id
                                  ? "bg-warning-container text-warning"
                                  : t.assigned_employee_id === profile.id
                                  ? "bg-primary-container text-primary"
                                  : "bg-surface-subtle text-secondary-text"
                              }`}
                            >
                              {ownerLabel}
                            </span>
                          </div>
                        </motion.button>
                      );
                    })
                  )}
                </div>
              </section>

              {/* COL 4 — LIVE CONVERSATION STREAM + POWER COMPOSER */}
              <main className="flex-1 min-w-0 h-full flex flex-col bg-background overflow-hidden">
                {!selectedTicket ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                    <span className="w-12 h-12 rounded-full bg-primary-container text-primary flex items-center justify-center">
                      <MessageSquare className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <div className="max-w-sm">
                      <h2 className="font-headline text-headline-sm text-dark-text">
                        Select a conversation
                      </h2>
                      <p className="font-body text-body-sm text-secondary-text mt-1">
                        Choose a ticket from the list or press{" "}
                        <kbd className="px-1 py-0.5 rounded bg-surface border border-border font-mono text-[11px]">
                          Ctrl+K
                        </kbd>{" "}
                        to jump directly to any thread.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Thread Header */}
                    <header className="px-3 sm:px-4 py-2.5 bg-surface border-b border-border flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <div className="min-w-0 flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-primary-container text-primary font-label text-label-md flex items-center justify-center shrink-0">
                          {getInitials(
                            selectedTicket.customer_name || "Customer"
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="font-title text-[15px] text-dark-text truncate">
                              {selectedTicket.customer_name || "Customer"}
                            </h2>
                            <span className="font-mono text-[11px] text-primary">
                              {selectedTicket.ticket_code}
                            </span>
                            {selectedTicket.order_ref && (
                              <span className="px-1.5 py-0.5 rounded bg-background border border-border font-mono text-[10px] text-secondary-text">
                                {selectedTicket.order_ref}
                              </span>
                            )}
                          </div>
                          <p className="font-body text-[11.5px] text-secondary-text truncate">
                            {selectedTicket.title}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Priority Select */}
                        <select
                          aria-label="Ticket priority"
                          value={selectedTicket.priority}
                          disabled={isUpdatingMeta}
                          onChange={(e) =>
                            void handlePriorityChange(
                              e.target.value as BackendTicket["priority"]
                            )
                          }
                          className={`h-7 px-2 rounded border font-label text-[11px] capitalize cursor-pointer focus:outline-none ${priorityBadgeClass(
                            selectedTicket.priority
                          )}`}
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>

                        {/* Status Select */}
                        <select
                          aria-label="Ticket status"
                          value={selectedTicket.status}
                          disabled={isUpdatingMeta}
                          onChange={(e) =>
                            void handleStatusChange(
                              e.target.value as BackendTicket["status"]
                            )
                          }
                          className="h-7 px-2 rounded border border-border bg-background font-label text-[11px] text-dark-text capitalize cursor-pointer focus:border-primary focus:outline-none"
                        >
                          <option value="open">Open</option>
                          <option value="assigned">Assigned</option>
                          <option value="in_progress">In Progress</option>
                          <option value="pending">Pending</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>

                        {/* Claim (unassigned) or read-only owner badge (peer-owned) */}
                        {isUnassigned && (
                          <button
                            type="button"
                            disabled={isClaiming}
                            onClick={() => void handleClaimTicket()}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-[11px] cursor-pointer disabled:opacity-60"
                          >
                            <Hand className="h-3 w-3" aria-hidden="true" />
                            <span>{isClaiming ? "Claiming…" : "Claim"}</span>
                          </button>
                        )}
                        {isOwnedByPeer && (
                          <span
                            title="Use Transfer to reassign this ticket"
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-border bg-surface-subtle text-secondary-text font-label text-[11px]"
                          >
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>
                              Owned by{" "}
                              {firstName(selectedTicket.assigned_employee_name) ||
                                "teammate"}
                            </span>
                          </span>
                        )}

                        {/* Transfer */}
                        <button
                          type="button"
                          onClick={() => {
                            setTransferOpen(true);
                            void loadTeammates();
                          }}
                          title="Transfer ticket"
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-border bg-surface hover:border-primary/50 text-dark-text font-label text-[11px] cursor-pointer"
                        >
                          <ArrowRightLeft
                            className="h-3 w-3 text-secondary-text"
                            aria-hidden="true"
                          />
                          <span className="hidden xl:inline">Transfer</span>
                        </button>

                        {/* Summarize to Note */}
                        <button
                          type="button"
                          disabled={isSummarizing}
                          onClick={() => void handleSummarizeToNote()}
                          title="Summarize thread into internal note"
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-warning/35 bg-warning-container/60 hover:bg-warning-container text-warning font-label text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          <span className="hidden xl:inline">
                            {isSummarizing ? "Summarizing…" : "Summarize"}
                          </span>
                        </button>

                        {/* Resolve */}
                        {canResolve && (
                          <button
                            type="button"
                            disabled={isUpdatingMeta}
                            onClick={() => void handleStatusChange("resolved")}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-accent text-on-primary hover:opacity-90 font-label text-[11px] cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            <span className="hidden sm:inline">Resolve</span>
                          </button>
                        )}

                        {/* Toggle Right Details Pane */}
                        <button
                          type="button"
                          onClick={() => setRightPaneOpen((prev) => !prev)}
                          title="Toggle details pane (])"
                          aria-label="Toggle details pane"
                          className="hidden lg:flex h-7 w-7 items-center justify-center rounded border border-border bg-background hover:border-primary/40 text-secondary-text hover:text-dark-text cursor-pointer"
                        >
                          <PanelRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </header>

                    {/* Error banners (never silently swallow into empty list) */}
                    {(messagesError || notesError) && (
                      <div className="px-4 py-2 bg-error-container/75 border-b border-error/20 flex flex-wrap items-center justify-between gap-2 text-[12px] text-on-error-container shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <AlertCircle
                            className="h-3.5 w-3.5 text-error shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {messagesError || notesError}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedTicketId) {
                              void loadMessages(selectedTicketId);
                              void loadNotes(selectedTicketId);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-border text-dark-text font-label text-[11px] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </button>
                      </div>
                    )}

                    {/* Chronological Messages + Internal Notes Stream */}
                    <div
                      role="log"
                      aria-live="polite"
                      className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3 min-h-0"
                    >
                      {isLoadingThread && streamEntries.length === 0 ? (
                        <div className="flex flex-col gap-3 py-2">
                          <div className="self-start w-3/5 h-14 rounded-md skeleton-shimmer" />
                          <div className="self-end w-1/2 h-12 rounded-md skeleton-shimmer" />
                          <div className="self-start w-2/3 h-16 rounded-md skeleton-shimmer" />
                        </div>
                      ) : streamEntries.length === 0 ? (
                        <div className="my-auto text-center py-8">
                          <p className="font-title text-title-md text-dark-text">
                            No messages yet
                          </p>
                          <p className="font-body text-body-sm text-secondary-text mt-1">
                            Send the first reply or add a team note below.
                          </p>
                        </div>
                      ) : (
                        <AnimatePresence initial={false}>
                          {streamEntries.map((entry) => {
                            if (entry.kind === "note") {
                              const n = entry.data;
                              return (
                                <motion.div
                                  key={entry.id}
                                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  className="self-center w-full max-w-xl rounded-md border border-warning/35 bg-warning-container/80 px-3.5 py-2.5 text-on-warning-container"
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="inline-flex items-center gap-1.5 font-label text-[11px] text-warning">
                                      <Lock
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                      Internal Note • {n.author_name}
                                    </span>
                                    <span className="font-mono text-[10px] text-warning/80 tabular-nums">
                                      {formatShortTime(n.created_at)}
                                    </span>
                                  </div>
                                  <p className="font-body text-[13px] whitespace-pre-wrap break-words leading-relaxed">
                                    {n.note_text}
                                  </p>
                                </motion.div>
                              );
                            }

                            const m = entry.data;
                            const isCustomer = m.sender_role === "customer";
                            const isAgent = m.sender_role === "employee";
                            const isAi = m.sender_role === "ai";
                            const hasDiffTranslation =
                              Boolean(m.translated_text?.trim()) &&
                              m.translated_text?.trim() !==
                                m.original_text?.trim();
                            const showTrans = Boolean(
                              revealedTranslations[m.id]
                            );

                            return (
                              <motion.div
                                key={entry.id}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.16 }}
                                className={`flex flex-col max-w-[78%] ${
                                  isCustomer
                                    ? "self-start items-start"
                                    : "self-end items-end"
                                }`}
                              >
                                <div
                                  className={`mb-1 flex items-center gap-1.5 font-label text-[10.5px] ${
                                    isCustomer
                                      ? "text-secondary-text"
                                      : isAi
                                      ? "text-accent-text"
                                      : "text-primary"
                                  }`}
                                >
                                  {isCustomer ? (
                                    <span>
                                      {selectedTicket.customer_name ||
                                        "Customer"}
                                    </span>
                                  ) : isAi ? (
                                    <>
                                      <Bot
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                      <span>Seva Setu AI</span>
                                    </>
                                  ) : (
                                    <>
                                      <Headset
                                        className="h-3 w-3"
                                        aria-hidden="true"
                                      />
                                      <span>
                                        {m.sender_id === profile.id
                                          ? "You"
                                          : "Agent"}
                                      </span>
                                    </>
                                  )}
                                  <span className="font-mono text-[10px] text-secondary-text font-normal">
                                    {m.clientPending
                                      ? "Sending…"
                                      : m.clientFailed
                                      ? "Failed"
                                      : formatShortTime(m.created_at)}
                                  </span>
                                </div>

                                <div
                                  className={`rounded-md px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                                    isCustomer
                                      ? "bg-surface border border-border text-dark-text"
                                      : isAi
                                      ? "bg-gradient-to-br from-primary-container to-accent-container border border-accent/25 text-dark-text"
                                      : "bg-primary text-on-primary"
                                  } ${m.clientPending ? "opacity-75" : ""} ${
                                    m.clientFailed
                                      ? "ring-2 ring-error/60"
                                      : ""
                                  }`}
                                >
                                  <p>{m.original_text}</p>

                                  {hasDiffTranslation && (
                                    <div className="mt-2 pt-1.5 border-t border-current/15 flex flex-col gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRevealedTranslations((prev) => ({
                                            ...prev,
                                            [m.id]: !prev[m.id],
                                          }))
                                        }
                                        className={`self-start font-label text-[10.5px] underline underline-offset-2 cursor-pointer ${
                                          isAgent
                                            ? "text-on-primary/90"
                                            : "text-primary"
                                        }`}
                                      >
                                        {showTrans
                                          ? "Hide translated"
                                          : "Show translated"}
                                      </button>
                                      {showTrans && (
                                        <p
                                          className={`font-body text-[12px] italic ${
                                            isAgent
                                              ? "text-on-primary/85"
                                              : "text-secondary-text"
                                          }`}
                                        >
                                          {m.translated_text}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {m.clientFailed && (
                                  <div className="mt-1 flex items-center gap-2 text-[11px] text-error">
                                    <span>
                                      {m.clientError || "Failed to send"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void sendPublicMessage(
                                          m.original_text,
                                          m.id
                                        )
                                      }
                                      className="font-label underline cursor-pointer"
                                    >
                                      Retry
                                    </button>
                                  </div>
                                )}
                              </motion.div>
                            );
                          })}
                        </AnimatePresence>
                      )}
                      <div ref={streamEndRef} />
                    </div>

                    {/* DOCKED POWER COMPOSER */}
                    <div
                      className={`shrink-0 border-t transition-colors duration-200 px-3 sm:px-4 pt-2 pb-3 relative ${
                        isNoteMode
                          ? "bg-warning-container/45 border-warning/40"
                          : "bg-surface border-border"
                      }`}
                    >
                      {/* Slash Commands Popover */}
                      <AnimatePresence>
                        {matchingSlash.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            className="absolute bottom-full left-4 mb-2 w-72 bg-surface border border-border rounded-md shadow-xl overflow-hidden z-30"
                          >
                            <p className="px-3 py-1.5 border-b border-border bg-background font-label text-[10px] uppercase tracking-wider text-secondary-text">
                              Slash Commands
                            </p>
                            <div className="max-h-56 overflow-y-auto divide-y divide-border/60">
                              {matchingSlash.map((cmd) => (
                                <button
                                  key={cmd.id}
                                  type="button"
                                  onClick={() => handleRunSlashCommand(cmd.id)}
                                  className="w-full text-left px-3 py-2 hover:bg-primary-container/40 cursor-pointer flex flex-col gap-0.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-[12px] text-primary">
                                      {cmd.command}
                                    </span>
                                    <span className="font-label text-[11px] text-dark-text">
                                      {cmd.label}
                                    </span>
                                  </div>
                                  <span className="font-body text-[11px] text-secondary-text">
                                    {cmd.description}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Canned Replies (#) Popover */}
                      <AnimatePresence>
                        {matchingCanned.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            className="absolute bottom-full left-4 mb-2 w-80 bg-surface border border-border rounded-md shadow-xl overflow-hidden z-30"
                          >
                            <p className="px-3 py-1.5 border-b border-border bg-background font-label text-[10px] uppercase tracking-wider text-secondary-text">
                              Canned Replies (EN / HI)
                            </p>
                            <div className="max-h-60 overflow-y-auto divide-y divide-border/60">
                              {matchingCanned.map((tpl) => (
                                <button
                                  key={tpl.id}
                                  type="button"
                                  onClick={() => handleInsertCanned(tpl.body)}
                                  className="w-full text-left px-3 py-2 hover:bg-primary-container/40 cursor-pointer flex flex-col gap-0.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-label text-[12px] text-dark-text">
                                      {tpl.title}
                                    </span>
                                    <span className="px-1.5 py-px rounded bg-primary-container text-primary font-mono text-[9px]">
                                      #{tpl.shortcut} • {tpl.lang}
                                    </span>
                                  </div>
                                  <p className="font-body text-[11px] text-secondary-text line-clamp-2">
                                    {tpl.body}
                                  </p>
                                </button>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* AI Draft Ghost Card (GSAP word-by-word reveal) */}
                      <AnimatePresence>
                        {!isNoteMode && aiDraftText && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 4 }}
                            className="mb-2 p-2.5 rounded-md border border-accent/30 bg-accent-container/45 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="inline-flex items-center gap-1 font-label text-[10px] uppercase tracking-wider text-accent-text mb-1">
                                <Sparkles
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                AI Draft Suggestion
                              </span>
                              <WordRevealText
                                text={aiDraftText}
                                revealKey={`ghost-${selectedTicket.id}-${aiDraftText.length}`}
                                className="font-body text-[12px] text-dark-text line-clamp-2"
                                stagger={0.01}
                              />
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setDraftText(aiDraftText);
                                  setAiDraftText(null);
                                  composerRef.current?.focus();
                                }}
                                className="px-2 py-1 rounded bg-accent text-on-primary font-label text-[11px] hover:opacity-90 cursor-pointer"
                              >
                                Insert into reply
                              </button>
                              <button
                                type="button"
                                onClick={() => setAiDraftText(null)}
                                aria-label="Dismiss AI draft"
                                className="p-1 rounded text-secondary-text hover:text-dark-text cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Mode Toggle + Quick Phrase Chips */}
                      <div className="flex items-center justify-between gap-2 mb-2 overflow-x-auto">
                        <div className="inline-flex items-center p-0.5 rounded-full border border-border bg-background shrink-0">
                          <button
                            type="button"
                            onClick={() => setComposerMode("message")}
                            className={`px-2.5 py-1 rounded-full font-label text-[11px] transition-colors cursor-pointer ${
                              !isNoteMode
                                ? "bg-primary text-on-primary"
                                : "text-secondary-text hover:text-dark-text"
                            }`}
                          >
                            Message
                          </button>
                          <button
                            type="button"
                            onClick={() => setComposerMode("note")}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-[11px] transition-colors cursor-pointer ${
                              isNoteMode
                                ? "bg-warning text-on-warning"
                                : "text-secondary-text hover:text-dark-text"
                            }`}
                          >
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            Note
                          </button>
                        </div>

                        {!isNoteMode && (
                          <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto">
                            {QUICK_PHRASES.map((phrase) => (
                              <button
                                key={phrase}
                                type="button"
                                onClick={() => {
                                  setDraftText((prev) =>
                                    prev.trim()
                                      ? `${prev.trim()} ${phrase}`
                                      : phrase
                                  );
                                  composerRef.current?.focus();
                                }}
                                className="px-2 py-0.5 rounded-full border border-border bg-background hover:border-primary/50 hover:text-primary font-body text-[11px] text-secondary-text whitespace-nowrap cursor-pointer shrink-0"
                              >
                                {phrase}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Composer Input Form */}
                      <form
                        onSubmit={(e) => void handleComposerSubmit(e)}
                        className="flex flex-col gap-2"
                      >
                        <textarea
                          ref={composerRef}
                          rows={2}
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          onKeyDown={handleComposerKeyDown}
                          placeholder={
                            isNoteMode
                              ? "Write a private internal note (hidden from customer)…"
                              : "Reply to customer… Type / for commands or # for EN/HI templates"
                          }
                          className={`w-full resize-none rounded-md border px-3 py-2 font-body text-[13.5px] focus:outline-none focus:ring-2 transition-colors ${
                            isNoteMode
                              ? "border-warning/45 bg-surface text-on-warning-container placeholder:text-warning/70 focus:border-warning focus:ring-warning/20"
                              : "border-border bg-background text-dark-text placeholder:text-secondary-text focus:border-primary focus:ring-primary/15"
                          }`}
                        />

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {/* Polish / AI Transform Wand */}
                            <div ref={polishMenuRef} className="relative">
                              <button
                                type="button"
                                disabled={!draftText.trim() || isPolishing}
                                onClick={() =>
                                  setPolishMenuOpen((prev) => !prev)
                                }
                                title="Polish or transform draft with AI"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border bg-surface hover:border-primary/50 text-dark-text font-label text-[11px] cursor-pointer disabled:opacity-45"
                              >
                                <Wand2
                                  className={`h-3.5 w-3.5 text-primary ${
                                    isPolishing ? "animate-pulse" : ""
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>
                                  {isPolishing ? "Polishing…" : "Polish"}
                                </span>
                              </button>

                              <AnimatePresence>
                                {polishMenuOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: 6 }}
                                    className="absolute bottom-full left-0 mb-1.5 w-44 bg-surface border border-border rounded-md shadow-lg overflow-hidden z-30"
                                  >
                                    {POLISH_MODES.map((m) => (
                                      <button
                                        key={m.id}
                                        type="button"
                                        onClick={() =>
                                          void handlePolishText(m.id)
                                        }
                                        className="w-full text-left px-3 py-1.5 text-[12px] font-body text-dark-text hover:bg-primary-container/50 cursor-pointer"
                                      >
                                        {m.label}
                                      </button>
                                    ))}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>

                            {/* Trigger Copilot suggestion */}
                            <button
                              type="button"
                              onClick={() => {
                                setRightPaneOpen(true);
                                setDetailsTab("copilot");
                                void loadAiContext(selectedTicket.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border bg-surface hover:border-accent/50 text-accent-text font-label text-[11px] cursor-pointer"
                            >
                              <Sparkles
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span className="hidden sm:inline">
                                AI Draft
                              </span>
                            </button>
                          </div>

                          <button
                            type="submit"
                            disabled={!draftText.trim() || isSending}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded font-label text-[12px] transition-colors cursor-pointer disabled:opacity-50 ${
                              isNoteMode
                                ? "bg-warning text-on-warning hover:opacity-90"
                                : "bg-primary text-on-primary hover:bg-primary-hover"
                            }`}
                          >
                            {isNoteMode ? (
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {isNoteMode ? "Add Internal Note" : "Send Reply"}
                            </span>
                          </button>
                        </div>
                      </form>
                    </div>
                  </>
                )}
              </main>

              {/* COL 5 — COLLAPSIBLE DETAILS & AI COPILOT PANEL (320px) */}
              <motion.aside
                initial={false}
                animate={{
                  width: rightPaneOpen ? 320 : 0,
                  opacity: rightPaneOpen ? 1 : 0,
                }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="shrink-0 overflow-hidden hidden lg:block"
              >
                <DetailsCopilotPanel
                  ticket={selectedTicket}
                  currentUserId={profile.id}
                  nowMs={nowMs}
                  activeTab={detailsTab}
                  onTabChange={setDetailsTab}
                  aiContext={aiContext}
                  isLoadingAi={isLoadingAi}
                  aiError={aiError}
                  isUpdatingTags={isUpdatingTags}
                  onRefreshAi={() => {
                    if (selectedTicket) void loadAiContext(selectedTicket.id);
                  }}
                  onToggleTag={handleToggleTag}
                  onAddCustomTag={handleAddCustomTag}
                  onUseSuggestedReply={(text) => {
                    setComposerMode("message");
                    setDraftText(text);
                    composerRef.current?.focus();
                    toast.success("Suggested reply inserted");
                  }}
                />
              </motion.aside>
            </div>
          )}
        </div>

        {/* MODALS */}
        <TransferModal
          open={transferOpen}
          ticket={selectedTicket}
          teammates={teammates}
          currentUserId={profile.id}
          isLoadingTeammates={isLoadingTeammates}
          onClose={() => setTransferOpen(false)}
          onConfirm={handleTransferConfirm}
        />

        <CommandPaletteModal
          open={commandOpen}
          tickets={tickets}
          isNoteMode={isNoteMode}
          onClose={() => setCommandOpen(false)}
          onSelectTicket={(id) => {
            setSelectedTicketId(id);
            setRailView("inbox");
          }}
          onSelectQueue={(queue) => {
            setActiveQueue(queue);
            setRailView("inbox");
          }}
          onToggleNoteMode={() =>
            setComposerMode((prev) => (prev === "message" ? "note" : "message"))
          }
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onRefresh={() => {
            void loadTickets(false);
            void loadCounts();
          }}
        />

        <ShortcutsModal
          open={shortcutsOpen}
          onClose={() => setShortcutsOpen(false)}
        />

        {profileOpen && (
          <EmployeeProfileModal
            open={profileOpen}
            profile={profile}
            onClose={() => setProfileOpen(false)}
            onSave={handleSaveProfile}
          />
        )}
      </div>
    </MotionConfig>
  );
}
