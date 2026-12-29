"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CornerDownLeft,
  Inbox,
  Keyboard,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type {
  BackendTicket,
  EmployeeTicketQueueFilter,
} from "@/lib/api/employee";
import {
  QUEUE_ITEMS,
  priorityDotClass,
} from "@/components/employee/inbox/inbox-utils";

interface CommandItem {
  id: string;
  section: "Actions" | "Queues" | "Tickets";
  label: string;
  subtitle?: string;
  ticketCode?: string;
  priority?: BackendTicket["priority"];
  run: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  tickets: BackendTicket[];
  isNoteMode: boolean;
  onClose: () => void;
  onSelectTicket: (ticketId: string) => void;
  onSelectQueue: (queue: EmployeeTicketQueueFilter) => void;
  onToggleNoteMode: () => void;
  onOpenShortcuts: () => void;
  onRefresh: () => void;
}

export function CommandPaletteModal({
  open,
  tickets,
  isNoteMode,
  onClose,
  onSelectTicket,
  onSelectQueue,
  onToggleNoteMode,
  onOpenShortcuts,
  onRefresh,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();

    const actionItems: CommandItem[] = [
      {
        id: "action-note-mode",
        section: "Actions",
        label: isNoteMode
          ? "Switch Composer to Public Reply"
          : "Switch Composer to Internal Note",
        subtitle: "Ctrl+Alt+P",
        run: () => {
          onToggleNoteMode();
          onClose();
        },
      },
      {
        id: "action-refresh",
        section: "Actions",
        label: "Refresh Queues & Threads",
        subtitle: "Sync latest tickets from server",
        run: () => {
          onRefresh();
          onClose();
        },
      },
      {
        id: "action-shortcuts",
        section: "Actions",
        label: "View Keyboard Shortcuts",
        subtitle: "Press ?",
        run: () => {
          onClose();
          onOpenShortcuts();
        },
      },
    ];

    const queueItems: CommandItem[] = QUEUE_ITEMS.map((queue) => ({
      id: `queue-${queue.id}`,
      section: "Queues",
      label: `Go to ${queue.label}`,
      subtitle: queue.group === "queues" ? "Queue" : "Lifecycle",
      run: () => {
        onSelectQueue(queue.id);
        onClose();
      },
    }));

    const ticketItems: CommandItem[] = tickets
      .slice(0, 40)
      .map((ticket) => ({
        id: `ticket-${ticket.id}`,
        section: "Tickets",
        label: ticket.customer_name || "Customer",
        subtitle: ticket.title,
        ticketCode: ticket.ticket_code,
        priority: ticket.priority,
        run: () => {
          onSelectTicket(ticket.id);
          onClose();
        },
      }));

    const all = [...actionItems, ...queueItems, ...ticketItems];
    if (!q) {
      return [...actionItems, ...queueItems.slice(0, 4), ...ticketItems.slice(0, 6)];
    }

    return all.filter((item) => {
      const hay = `${item.label} ${item.subtitle ?? ""} ${
        item.ticketCode ?? ""
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [
    isNoteMode,
    onClose,
    onOpenShortcuts,
    onRefresh,
    onSelectQueue,
    onSelectTicket,
    onToggleNoteMode,
    query,
    tickets,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        items.length ? (prev - 1 + items.length) % items.length : 0
      );
    } else if (e.key === "Enter" && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].run();
    }
  };

  const grouped = useMemo(() => {
    const map: Record<string, Array<CommandItem & { flatIdx: number }>> = {};
    items.forEach((item, flatIdx) => {
      if (!map[item.section]) map[item.section] = [];
      map[item.section].push({ ...item, flatIdx });
    });
    return map;
  }, [items]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Command Palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-dark-text/30 backdrop-blur-[1px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-surface border border-border rounded-md shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-4 py-3 border-b border-border flex items-center gap-2.5">
              <Search
                className="h-4 w-4 text-secondary-text shrink-0"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search ticket code, customer, queue, or action…"
                className="flex-1 bg-transparent text-dark-text placeholder:text-secondary-text font-body text-body-md focus:outline-none"
              />
              <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded border border-border bg-background font-mono text-[10px] text-secondary-text">
                ESC
              </kbd>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="p-1 rounded text-secondary-text hover:text-dark-text cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2 flex flex-col gap-2">
              {items.length === 0 ? (
                <div className="py-10 text-center font-body text-body-sm text-secondary-text">
                  No matching tickets, queues, or actions.
                </div>
              ) : (
                (["Actions", "Queues", "Tickets"] as const).map((section) => {
                  const list = grouped[section];
                  if (!list || list.length === 0) return null;
                  return (
                    <div key={section} className="flex flex-col gap-0.5">
                      <p className="px-2.5 py-1 font-label text-[10px] uppercase tracking-wider text-secondary-text">
                        {section}
                      </p>
                      {list.map((item) => {
                        const selected = item.flatIdx === activeIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(item.flatIdx)}
                            onClick={item.run}
                            className={`w-full text-left px-2.5 py-2 rounded flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              selected
                                ? "bg-primary-container text-primary"
                                : "hover:bg-background text-dark-text"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {item.section === "Tickets" ? (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${priorityDotClass(
                                    item.priority ?? "low"
                                  )}`}
                                />
                              ) : item.section === "Queues" ? (
                                <Inbox
                                  className="h-3.5 w-3.5 shrink-0 opacity-75"
                                  aria-hidden="true"
                                />
                              ) : item.id === "action-note-mode" ? (
                                <Lock
                                  className="h-3.5 w-3.5 shrink-0 text-warning"
                                  aria-hidden="true"
                                />
                              ) : item.id === "action-refresh" ? (
                                <RefreshCw
                                  className="h-3.5 w-3.5 shrink-0 opacity-75"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Sparkles
                                  className="h-3.5 w-3.5 shrink-0 text-primary"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-label text-label-lg truncate">
                                    {item.label}
                                  </span>
                                  {item.ticketCode && (
                                    <span className="font-mono text-[11px] text-secondary-text shrink-0">
                                      {item.ticketCode}
                                    </span>
                                  )}
                                </div>
                                {item.subtitle && (
                                  <p className="font-body text-[12px] text-secondary-text truncate">
                                    {item.subtitle}
                                  </p>
                                )}
                              </div>
                            </div>
                            {selected && (
                              <CornerDownLeft
                                className="h-3.5 w-3.5 shrink-0 opacity-75"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  entries: Array<{ keys: string[]; label: string }>;
}> = [
  {
    title: "Navigation",
    entries: [
      { keys: ["Ctrl", "K"], label: "Open command palette / quick search" },
      { keys: ["Alt", "↓"], label: "Select next conversation" },
      { keys: ["Alt", "↑"], label: "Select previous conversation" },
    ],
  },
  {
    title: "Workspace Panels",
    entries: [
      { keys: ["["], label: "Toggle queue sidebar" },
      { keys: ["]"], label: "Toggle details & AI Copilot pane" },
    ],
  },
  {
    title: "Composer & Templates",
    entries: [
      { keys: ["Alt", "J"], label: "Focus message composer" },
      { keys: ["Ctrl", "Alt", "P"], label: "Toggle Message ↔ Internal Note" },
      { keys: ["/"], label: "Open slash commands menu" },
      { keys: ["#"], label: "Open EN / HI canned replies" },
    ],
  },
  {
    title: "General",
    entries: [
      { keys: ["?"], label: "Show this keyboard shortcuts guide" },
      { keys: ["Esc"], label: "Close active modal or popover" },
    ],
  },
];

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/30 backdrop-blur-[1px] p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-surface border border-border rounded-md shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-border bg-background flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Keyboard
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <h2 className="font-headline text-headline-sm text-dark-text">
                  Keyboard Shortcuts
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close shortcuts modal"
                className="p-1.5 rounded text-secondary-text hover:text-dark-text hover:bg-surface-subtle cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
              {SHORTCUT_GROUPS.map((group) => (
                <div key={group.title} className="flex flex-col gap-2">
                  <h3 className="font-label text-[11px] uppercase tracking-wider text-secondary-text">
                    {group.title}
                  </h3>
                  <div className="flex flex-col gap-1.5">
                    {group.entries.map((entry) => (
                      <div
                        key={entry.label}
                        className="flex items-center justify-between gap-2 py-1 border-b border-border/60 last:border-b-0"
                      >
                        <span className="font-body text-[12px] text-dark-text">
                          {entry.label}
                        </span>
                        <span className="inline-flex items-center gap-0.5 shrink-0">
                          {entry.keys.map((k) => (
                            <kbd
                              key={k}
                              className="px-1.5 py-0.5 rounded border border-border-strong bg-background font-mono text-[10px] text-dark-text"
                            >
                              {k}
                            </kbd>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
