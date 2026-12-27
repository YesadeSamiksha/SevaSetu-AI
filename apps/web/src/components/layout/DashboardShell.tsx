"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, LogOut, User as UserIcon } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { logoutUser } from "@/lib/api/auth";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";
import type {
  DashboardUser,
  NotificationItem,
  SidebarNavItem,
} from "@/types/dashboard";

export interface DashboardShellLabels {
  notificationsTitle?: string;
  newSuffix?: string;
  loadingNotifications?: string;
  emptyNotifications?: string;
  unreadLabel?: string;
  markAsRead?: string;
  signOut?: string;
  profileLabel?: string;
}

interface DashboardShellProps {
  portalTitle: string;
  navItems: SidebarNavItem[];
  activeNavId: string;
  onSelectNav?: (id: string) => void;
  user: DashboardUser;
  onOpenProfile?: () => void;
  notifications: NotificationItem[];
  notificationsLoading?: boolean;
  notificationsError?: string | null;
  onMarkNotificationRead?: (notificationId: string) => void;
  headerRight?: ReactNode;
  labels?: DashboardShellLabels;
  children: ReactNode;
}

export function DashboardShell({
  portalTitle,
  navItems,
  activeNavId,
  onSelectNav,
  user,
  onOpenProfile,
  notifications,
  notificationsLoading = false,
  notificationsError = null,
  onMarkNotificationRead,
  headerRight,
  labels,
  children,
}: DashboardShellProps) {
  const router = useRouter();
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
    <div className="bg-background text-on-background font-body antialiased min-h-screen flex flex-col">
      {/* Top Navigation Header (Sidebar-free responsive layout) */}
      <header
        className={`sticky top-0 bg-surface border-b border-border ${
          notifOpen ? "z-[35]" : "z-20"
        }`}
      >
        <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-16 flex items-center justify-between gap-1.5 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link href="/" className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <BrandLogo size={24} />
              <span className="font-headline text-xs sm:text-headline-sm text-dark-text whitespace-nowrap">
                Seva Setu AI
              </span>
            </Link>
            <span className="hidden sm:inline-block text-border">/</span>
            <span className="hidden sm:inline-block font-title text-title-sm text-secondary-text truncate">
              {portalTitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            {headerRight}

            <div ref={notifContainerRef} className="relative">
              <button
                ref={notifButtonRef}
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label={labels?.notificationsTitle ?? "Notifications"}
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
                  aria-label={labels?.notificationsTitle ?? "Notifications"}
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-md shadow-md p-4 flex flex-col gap-3 z-40"
                >
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="font-title text-title-md text-dark-text">
                      {labels?.notificationsTitle ?? "Notifications"}
                    </span>
                    <span className="font-label text-label-sm text-accent-text">
                      {unreadCount} {labels?.newSuffix ?? "new"}
                    </span>
                  </div>
                  {notificationsLoading ? (
                    <p className="font-body text-body-sm text-secondary-text py-2">
                      {labels?.loadingNotifications ?? "Loading notifications…"}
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
                      {labels?.emptyNotifications ?? "No notifications yet."}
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
                                  {labels?.unreadLabel ?? "Unread"}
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
                                  {labels?.markAsRead ?? "Mark as read"}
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

            {onOpenProfile ? (
              <button
                type="button"
                onClick={onOpenProfile}
                title={labels?.profileLabel ?? "Profile"}
                className="inline-flex items-center gap-2 px-2 py-1 rounded border border-border bg-background hover:bg-surface-subtle cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-primary-container text-primary flex items-center justify-center font-label text-label-sm shrink-0">
                  {user.initials}
                </span>
                <span className="hidden md:inline font-label text-label-sm text-dark-text max-w-[120px] truncate">
                  {user.name}
                </span>
                <UserIcon
                  className="h-3.5 w-3.5 text-secondary-text hidden sm:inline"
                  aria-hidden="true"
                />
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-2 px-2 py-1 rounded border border-border bg-background">
                <span className="w-7 h-7 rounded-full bg-primary-container text-primary flex items-center justify-center font-label text-label-sm shrink-0">
                  {user.initials}
                </span>
                <span className="hidden md:inline font-label text-label-sm text-dark-text max-w-[120px] truncate">
                  {user.name}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              aria-label={labels?.signOut ?? "Sign out"}
              title={labels?.signOut ?? "Sign out"}
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded border border-border bg-surface text-secondary-text hover:text-dark-text hover:bg-surface-subtle font-body text-body-sm cursor-pointer shrink-0"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {labels?.signOut ?? "Sign out"}
              </span>
            </button>
          </div>
        </div>

        {/* Horizontal Top Navigation Bar */}
        <nav
          aria-label={portalTitle}
          className="border-t border-border bg-background/60"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-1.5 flex items-center gap-1.5 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeNavId;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={() => onSelectNav?.(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded whitespace-nowrap transition-colors duration-state-change shrink-0 ${
                    isActive
                      ? "bg-primary-container text-primary font-label text-label-md"
                      : "text-secondary-text hover:bg-surface-subtle hover:text-dark-text font-body text-body-sm"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full font-label text-[11px] tabular-nums ${
                        item.badgeTone === "primary"
                          ? "bg-primary text-on-primary"
                          : "bg-surface-subtle text-secondary-text"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-6">
        {children}
      </main>
    </div>
  );
}
