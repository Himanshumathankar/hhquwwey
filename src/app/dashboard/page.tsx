"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Eye,
  BellDot,
  Ticket as TicketIcon,
  Clock,
  CheckCircle2,
  MessageSquareWarning,
  Archive,
  FolderOpen,
  Megaphone,
  Pin,
} from "lucide-react";
import { ParticipantHeader, ParticipantInfo } from "@/components/participant/participant-header";
import { AnnouncementPopup, AnnouncementItem } from "@/components/participant/announcement-popup";
import { StatusBadge } from "@/components/ui/badges";
import { formatIST } from "@/lib/time";
import { STATUS_LABELS } from "@/lib/constants";
import { TicketStatus } from "@prisma/client";

interface TicketSummaryItem {
  id: string;
  ticketNumber: string;
  subject: string;
  status: TicketStatus;
  hasUnreadSupportResponse: boolean;
  createdAt: string;
  updatedAt: string;
  category: { id: string; name: string };
}

interface SummaryCounts {
  total: number;
  open: number;
  inProgress: number;
  awaitingResponse: number;
  resolved: number;
  closed: number;
}

interface CategoryItem {
  id: string;
  name: string;
}

export default function ParticipantDashboardPage() {
  const router = useRouter();
  const [participant, setParticipant] = useState<ParticipantInfo | null>(null);
  const [tickets, setTickets] = useState<TicketSummaryItem[]>([]);
  const [summary, setSummary] = useState<SummaryCounts>({
    total: 0,
    open: 0,
    inProgress: 0,
    awaitingResponse: 0,
    resolved: 0,
    closed: 0,
  });
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [unreadAnnouncements, setUnreadAnnouncements] = useState<AnnouncementItem[]>([]);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    Promise.all([
      fetch("/api/participant/me").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/categories").then((r) => (r.ok ? r.json() : { categories: [] })),
      fetch("/api/participant/announcements").then((r) =>
        r.ok ? r.json() : { announcements: [], unreadCount: 0 }
      ),
      fetch("/api/participant/tickets").then((r) => (r.ok ? r.json() : null)),
    ]).then(([meData, catData, annData, ticketData]) => {
      if (!meData?.authenticated) {
        router.replace("/");
        return;
      }
      setParticipant(meData.participant);
      setCategories(catData.categories || []);
      const allAnn: AnnouncementItem[] = annData.announcements || [];
      setAnnouncements(allAnn);
      const unread = allAnn.filter((a) => !a.isRead);
      setUnreadAnnouncements(unread);
      if (unread.length > 0) {
        setAnnouncementModalOpen(true);
      }
      if (ticketData) {
        setTickets(ticketData.tickets || []);
        if (ticketData.summary) setSummary(ticketData.summary);
        setLoading(false);
      }
    });
  }, [router]);

  const handleMarkAnnouncementsRead = async () => {
    setAnnouncementModalOpen(false);
    await fetch("/api/participant/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setAnnouncements((prev) => prev.map((a) => ({ ...a, isRead: true })));
    setUnreadAnnouncements([]);
  };

  const loadTickets = useCallback(async () => {
    if (!participant) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedQ) params.set("q", debouncedQ);
      if (categoryId) params.set("categoryId", categoryId);
      if (statusFilter) params.set("status", statusFilter);
      if (dateFilter) params.set("date", dateFilter);

      const res = await fetch(`/api/participant/tickets?${params.toString()}`);
      if (res.status === 401) {
        router.replace("/session-expired");
        return;
      }
      const data = await res.json();
      setTickets(data.tickets || []);
      if (data.summary) setSummary(data.summary);
    } finally {
      setLoading(false);
    }
  }, [participant, debouncedQ, categoryId, statusFilter, dateFilter, router]);

  const hasFilters = Boolean(debouncedQ || categoryId || statusFilter || dateFilter);
  const isInitialMountRef = React.useRef(true);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    loadTickets();
  }, [loadTickets]);

  if (!participant) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] p-8">
        <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
          <div className="h-12 rounded-xl bg-[var(--bg-muted)]" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl bg-[var(--bg-muted)]" />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-[var(--bg-muted)]" />
        </div>
      </div>
    );
  }

  const summaryCards = [
    { label: "Total Tickets", value: summary.total, icon: TicketIcon, color: "text-slate-600 dark:text-slate-300" },
    { label: "Open Tickets", value: summary.open, icon: FolderOpen, color: "text-sky-600 dark:text-sky-400" },
    { label: "In Progress", value: summary.inProgress, icon: Clock, color: "text-indigo-600 dark:text-indigo-400" },
    { label: "Awaiting Your Response", value: summary.awaitingResponse, icon: MessageSquareWarning, color: "text-amber-600 dark:text-amber-400" },
    { label: "Resolved Tickets", value: summary.resolved, icon: CheckCircle2, color: "text-teal-600 dark:text-teal-400" },
    { label: "Closed Tickets", value: summary.closed, icon: Archive, color: "text-slate-500 dark:text-slate-400" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <ParticipantHeader
        participant={participant}
        unreadAnnouncementsCount={unreadAnnouncements.length}
        onOpenAnnouncements={() => {
          const el = document.getElementById("announcements");
          if (el) el.scrollIntoView({ behavior: "smooth" });
        }}
      />

      <AnnouncementPopup
        open={announcementModalOpen}
        announcements={unreadAnnouncements}
        onMarkRead={handleMarkAnnouncementsRead}
        onClose={() => setAnnouncementModalOpen(false)}
      />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 space-y-8">
        {/* Welcome + Primary CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              Welcome to your Support Dashboard
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Submit your queries, track your requests, and view responses from the HealthHack
              organising team.
            </p>
          </div>

          <Link
            href="/tickets/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors shrink-0 min-h-12"
          >
            <Plus className="h-4 w-4" />
            <span>+ Ask a Question</span>
          </Link>
        </div>

        {/* Summary Cards */}
        <section aria-label="Ticket summary" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {card.label}
                  </span>
                  <Icon className={`h-4 w-4 ${card.color}`} />
                </div>
                <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{card.value}</p>
              </div>
            );
          })}
        </section>

        {/* My Support Tickets */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">My Support Tickets</h2>

              <search className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="relative">
                  <Search className="h-4 w-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search by Ticket ID or subject"
                    placeholder="Ticket ID or subject..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-9 pr-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <select
                  aria-label="Filter by category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="">All Statuses</option>
                  {Object.entries(STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  aria-label="Filter by submission date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </search>
            </div>
          </div>

          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-14 rounded-xl bg-[var(--bg-muted)]" />
              ))}
            </div>
          ) : tickets.length === 0 ? (
            <div className="p-12 text-center">
              {/* Healthcare + Tech Empty State SVG */}
              <svg
                viewBox="0 0 120 90"
                className="mx-auto h-24 w-32 text-teal-600/80 dark:text-teal-400/80 mb-4"
                fill="none"
                aria-hidden="true"
              >
                <rect x="18" y="14" width="84" height="62" rx="12" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 4" />
                <path d="M35 46h14l6-14 8 26 7-12h15" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                {hasFilters ? "No matching tickets found" : "No support tickets yet."}
              </h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-md mx-auto">
                {hasFilters
                  ? "Try clearing your search or filter selections."
                  : "No support tickets yet. Have a question? Our organising team is here to help."}
              </p>
              {!hasFilters && (
                <Link
                  href="/tickets/new"
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Ask Your First Question
                </Link>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-5 py-3.5">Ticket ID</th>
                      <th className="px-5 py-3.5">Subject</th>
                      <th className="px-5 py-3.5">Category</th>
                      <th className="px-5 py-3.5">Created (IST)</th>
                      <th className="px-5 py-3.5">Last Updated (IST)</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {tickets.map((t) => (
                      <tr
                        key={t.id}
                        className="hover:bg-[var(--bg-muted)]/40 transition-colors"
                      >
                        <td className="px-5 py-4 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span>{t.ticketNumber}</span>
                            {t.hasUnreadSupportResponse && (
                              <span
                                title="Unread support response"
                                className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                              >
                                <BellDot className="h-3 w-3" />
                                New Reply
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 font-medium text-[var(--text-primary)] max-w-xs truncate">
                          {t.subject}
                        </td>
                        <td className="px-5 py-4 text-[var(--text-secondary)] whitespace-nowrap">
                          {t.category.name}
                        </td>
                        <td className="px-5 py-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {formatIST(t.createdAt)}
                        </td>
                        <td className="px-5 py-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {formatIST(t.updatedAt)}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <Link
                            href={`/tickets/${t.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Ticket
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card Layout */}
              <div className="md:hidden divide-y divide-[var(--border-subtle)]">
                {tickets.map((t) => (
                  <div key={t.id} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                        {t.ticketNumber}
                      </span>
                      <StatusBadge status={t.status} />
                    </div>
                    {t.hasUnreadSupportResponse && (
                      <div className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                        <BellDot className="h-3 w-3" />
                        Unread response from support team
                      </div>
                    )}
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{t.subject}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{t.category.name}</p>
                    <div className="flex items-center justify-between pt-1 text-xs text-[var(--text-secondary)]">
                      <span>Updated {formatIST(t.updatedAt)}</span>
                      <Link
                        href={`/tickets/${t.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-teal-600 dark:text-teal-400"
                      >
                        View Ticket
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Latest Announcements Section */}
        <section
          id="announcements"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Latest Announcements
            </h2>
            {unreadAnnouncements.length > 0 && (
              <button
                type="button"
                onClick={handleMarkAnnouncementsRead}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                Mark all as read
              </button>
            )}
          </div>

          {announcements.length === 0 ? (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              No announcements from the organising committee yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {announcements.map((a) => (
                <article
                  key={a.id}
                  className={`rounded-xl border p-4 space-y-1.5 ${
                    !a.isRead
                      ? "border-teal-300 bg-teal-50/40 dark:border-teal-800 dark:bg-teal-950/30"
                      : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                      {a.isPinned && <Pin className="h-3.5 w-3.5 text-teal-600 shrink-0" />}
                      <span>{a.title}</span>
                    </h3>
                    <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                      {formatIST(a.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                    {a.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
