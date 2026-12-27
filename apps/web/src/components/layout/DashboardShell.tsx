"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, LogOut, Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { logoutUser } from "@/lib/api/auth";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import type {
  DashboardUser,
  NotificationItem,
  SidebarNavItem,
} from "@/types/dashboard";

interface DashboardShellProps {
  portalTitle: string;
  navItems: SidebarNavItem[];
  activeNavId: string;
  onSelectNav?: (id: string) => void;
  user: DashboardUser;
  notifications: NotificationItem[];
  notificationsLoading?: boolean;
  notificationsError?: string | null;
  onMarkNotificationRead?: (notificationId: string) => void;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function DashboardShell({
  portalTitle,
  navItems,
  activeNavId,
  onSelectNav,
  user,
  notifications,
  notificationsLoading = false,
  notificationsError = null,
  onMarkNotificationRead,
  headerRight,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement>(null);
  const notifButtonRef = useRef<HTMLButtonElement>(null);
  const notifPanelId = useId();

  useEffect(() => {
    if (!notifOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        notifContainerRef.current &&
        !notifContainerRef.current.contains(target)
      ) {
        setNotifOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setNotifOpen(false);
        notifButtonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [notifOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleSidebarEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSidebarOpen(false);
      }
    };
    document.addEventListener("keydown", handleSidebarEscape);
    return () => {
      document.removeEventListener("keydown", handleSidebarEscape);
    };
  }, [sidebarOpen]);

  const unreadCount = notifications.some((n) => n.isRead !== undefined)
    ? notifications.filter((n) => !n.isRead).length
    : notifications.length;

  const handleSignOut = async () => {
    const token = getAuthToken();
    if (token) {
      await logoutUser(token).catch(() => undefined);
    }
    clearAuthToken();
    router.replace("/login");
  };

  return (
    <div className="bg-background text-on-background font-body antialiased min-h-screen flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-dark-text/30 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-surface border-r border-border flex flex-col justify-between min-h-screen lg:translate-x-0 lg:static transition-transform duration-surface-enter ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col gap-6 p-4">
          <div className="flex items-center justify-between px-2 pt-1">
            <Link href="/" className="flex items-center gap-2.5">
              <BrandLogo size={26} />
              <span className="font-headline text-headline-sm text-dark-text">
                Seva Setu AI
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1 rounded text-secondary-text hover:text-dark-text"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav className="flex flex-col gap-1" aria-label={portalTitle}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeNavId;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => {
                    onSelectNav?.(item.id);
                    setSidebarOpen(false);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center justify-between px-3 py-2 rounded transition-colors duration-state-change ${
                    isActive
                      ? "bg-primary-container text-primary font-label text-label-lg"
                      : "text-secondary-text hover:bg-surface-subtle hover:text-dark-text font-body text-body-md"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full font-label text-label-sm tabular-nums ${
                        item.badgeTone === "primary"
                          ? "bg-primary-container text-on-primary-container"
                          : "bg-surface-subtle text-secondary-text"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-border flex flex-col gap-3">
          <div className="flex items-center gap-3 px-2">
            <div className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center font-label text-label-md shrink-0">
              {user.initials}
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-md text-dark-text truncate">
                {user.name}
              </p>
              <p className="font-body text-body-sm text-secondary-text truncate">
                {user.roleLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center gap-2 px-3 py-1.5 rounded text-secondary-text hover:text-dark-text hover:bg-surface-subtle font-body text-body-sm w-full text-left cursor-pointer"
          >
            <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header
          className={`sticky top-0 bg-surface border-b border-border px-4 sm:px-6 h-16 flex items-center justify-between gap-4 ${
            notifOpen ? "z-[35]" : "z-20"
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-border bg-surface text-dark-text hover:bg-surface-subtle"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="font-headline text-headline-sm text-dark-text">
              {portalTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {headerRight}

            <div ref={notifContainerRef} className="relative">
              <button
                ref={notifButtonRef}
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                aria-controls={notifPanelId}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded bg-surface text-secondary-text border border-border hover:text-dark-text hover:bg-surface-subtle cursor-pointer"
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    className="absolute top-2 right-2 w-2 h-2 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                )}
              </button>

              {notifOpen && (
                <div
                  id={notifPanelId}
                  role="region"
                  aria-label="Notifications"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-md shadow-md p-4 flex flex-col gap-3 z-40"
                >
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="font-title text-title-md text-dark-text">
                      Notifications
                    </span>
                    <span className="font-label text-label-sm text-accent-text">
                      {unreadCount} new
                    </span>
                  </div>
                  {notificationsLoading ? (
                    <p className="font-body text-body-sm text-secondary-text py-2">
                      Loading notifications…
                    </p>
                  ) : notificationsError ? (
                    <p
                      role="alert"
                      className="font-body text-body-sm text-error py-2"
                    >
                      {notificationsError}
                    </p>
                  ) : notifications.length === 0 ? (
                    <p className="font-body text-body-sm text-secondary-text py-2">
                      No notifications yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5 max-h-80 overflow-y-auto">
                      {notifications.map((n, index) => {
                        const isUnread = n.isRead === false;
                        return (
                          <div
                            key={n.id}
                            className={
                              index > 0
                                ? "text-left pt-2 border-t border-border"
                                : "text-left"
                            }
                          >
                            <div className="flex items-center justify-between gap-2 mb-0.5">
                              {n.notificationType && (
                                <span className="font-label text-[11px] uppercase tracking-wide text-secondary-text">
                                  {n.notificationType.replace(/_/g, " ")}
                                </span>
                              )}
                              {isUnread && (
                                <span className="inline-flex items-center gap-1 font-label text-[11px] text-primary">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-primary"
                                    aria-hidden="true"
                                  />
                                  Unread
                                </span>
                              )}
                            </div>
                            <p
                              className={`font-body text-body-sm ${
                                n.isRead
                                  ? "text-secondary-text"
                                  : "text-dark-text"
                              }`}
                            >
                              {n.message}
                            </p>
                            <div className="flex items-center justify-between gap-2 mt-1">
                              <span className="font-body text-[11px] text-secondary-text">
                                {n.timestamp}
                              </span>
                              {onMarkNotificationRead && isUnread && (
                                <button
                                  type="button"
                                  onClick={() => onMarkNotificationRead(n.id)}
                                  className="font-label text-[11px] text-primary hover:text-primary-hover cursor-pointer"
                                >
                                  Mark as read
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
