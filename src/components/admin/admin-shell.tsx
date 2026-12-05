"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Inbox,
  UserCheck,
  UserMinus,
  FolderOpen,
  Clock,
  MessageSquareWarning,
  CheckCircle2,
  Archive,
  Users,
  Shield,
  BarChart3,
  FileClock,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  Megaphone,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useToast } from "@/components/ui/toast";
import { PERMISSIONS } from "@/lib/constants";
import { formatIST } from "@/lib/time";

export interface AdminUserSession {
  id: string;
  email: string;
  fullName: string;
  role: { id: string; slug: string; name: string };
  permissions: string[];
  departmentIds: string[];
}

interface NotificationItem {
  id: string;
  ticketId: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

function AdminShellInner({
  children,
}: {
  children: (admin: AdminUserSession) => React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [admin, setAdmin] = useState<AdminUserSession | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    fetch("/api/admin/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.authenticated) {
          router.replace("/admin/login");
          return;
        }
        setAdmin(d.admin);
      });
  }, [router]);

  const loadNotifications = useCallback(async () => {
    const res = await fetch("/api/admin/notifications");
    if (res.ok) {
      const data = await res.json();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    }
  }, []);

  useEffect(() => {
    if (!admin) return;
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [admin, loadNotifications]);

  const markAllRead = async () => {
    await fetch("/api/admin/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    await loadNotifications();
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    toast({ title: "Signed out of Admin Portal", type: "info" });
    router.push("/admin/login");
  };

  if (!admin) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  const perms = new Set(admin.permissions);
  const can = (p: string) => perms.has(p);

  const navItems = [
    { label: "Overview", href: "/admin/dashboard", icon: LayoutDashboard, show: true },
    { label: "All Tickets", href: "/admin/tickets", icon: Inbox, show: true },
    { label: "My Assigned Tickets", href: "/admin/tickets?myAssigned=true", icon: UserCheck, show: true },
    { label: "Unassigned Tickets", href: "/admin/tickets?unassigned=true", icon: UserMinus, show: true },
    { label: "Open Tickets", href: "/admin/tickets?status=OPEN", icon: FolderOpen, show: true },
    { label: "In Progress", href: "/admin/tickets?status=IN_PROGRESS", icon: Clock, show: true },
    { label: "Awaiting Response", href: "/admin/tickets?status=AWAITING_PARTICIPANT_RESPONSE", icon: MessageSquareWarning, show: true },
    { label: "Resolved Tickets", href: "/admin/tickets?status=RESOLVED", icon: CheckCircle2, show: true },
    { label: "Closed Tickets", href: "/admin/tickets?status=CLOSED", icon: Archive, show: true },
    { label: "Announcements", href: "/admin/announcements", icon: Megaphone, show: true },
    { label: "All Teams", href: "/admin/participants", icon: Users, show: can(PERMISSIONS.PARTICIPANTS_VIEW) },
    { label: "Support Team", href: "/admin/users", icon: Shield, show: can(PERMISSIONS.USERS_MANAGE) || can(PERMISSIONS.DEPARTMENTS_MANAGE) },
    { label: "Analytics", href: "/admin/analytics", icon: BarChart3, show: can(PERMISSIONS.ANALYTICS_VIEW) },
    { label: "Audit Logs", href: "/admin/audit-logs", icon: FileClock, show: can(PERMISSIONS.AUDIT_LOGS_VIEW) },
    { label: "Settings", href: "/admin/settings", icon: Settings, show: can(PERMISSIONS.SETTINGS_MANAGE) || can(PERMISSIONS.FAQS_MANAGE) },
  ].filter((item) => item.show);

  const currentFull = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border-subtle)] px-4 py-3.5">
        <Link href="/admin/dashboard">
          <BrandLogo subtitle="Support Ops Portal" />
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentFull === item.href || (item.href === "/admin/dashboard" && pathname === "/admin/dashboard");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 font-semibold"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border-subtle)] p-3.5 space-y-2">
        <div className="px-2">
          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{admin.fullName}</p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">{admin.role.name}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-page)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[var(--bg-surface)] h-full border-r border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute right-2 top-3 p-1.5 text-[var(--text-secondary)]"
            >
              <X className="h-5 w-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              HealthHack 2027 Admin
            </span>
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
              className="relative rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl z-40 overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Notifications ({unreadCount} unread)
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-[var(--text-secondary)] text-center">
                      No notifications yet.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={async () => {
                          if (!n.isRead) {
                            await fetch("/api/admin/notifications", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: n.id }),
                            });
                            loadNotifications();
                          }
                          setNotifOpen(false);
                          if (n.ticketId) router.push(`/admin/tickets/${n.ticketId}`);
                        }}
                        className={`p-3.5 text-xs cursor-pointer hover:bg-[var(--bg-muted)]/60 ${
                          !n.isRead ? "bg-teal-50/50 dark:bg-teal-950/30" : ""
                        }`}
                      >
                        <p className="font-semibold text-[var(--text-primary)]">{n.title}</p>
                        <p className="mt-0.5 text-[var(--text-secondary)]">{n.message}</p>
                        <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                          {formatIST(n.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children(admin)}
        </main>
      </div>
    </div>
  );
}

export function AdminShell({
  children,
}: {
  children: (admin: AdminUserSession) => React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <AdminShellInner>{children}</AdminShellInner>
    </Suspense>
  );
}
