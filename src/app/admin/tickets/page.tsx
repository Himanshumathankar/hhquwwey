"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Table as TableIcon,
  Columns3,
  PanelLeft,
  Download,
  BookmarkPlus,
  Clock,
  SlidersHorizontal,
  ArrowUpDown,
} from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { PriorityBadge, StatusBadge, VerificationBadge } from "@/components/ui/badges";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatIST } from "@/lib/time";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/lib/constants";
import { TicketPriority, TicketStatus, VerificationStatus } from "@prisma/client";

interface AdminTicketRow {
  id: string;
  ticketNumber: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  submittedTeamName: string;
  submittedByName: string;
  teamLeaderStatus: string;
  createdAt: string;
  updatedAt: string;
  category: { id: string; name: string };
  assignedAdmin: { id: string; fullName: string } | null;
  participant: {
    id: string;
    hasTeamId: boolean;
    teamIdCode: string | null;
    email: string | null;
    verificationStatus: VerificationStatus;
  };
  sla: {
    ageLabel: string;
    isOverdue: boolean;
    isApproaching: boolean;
    overdueLabel: string;
  };
}

interface FilterOption {
  id: string;
  name?: string;
  fullName?: string;
}

const ALL_COLUMNS = [
  { key: "ticketNumber", label: "Ticket ID" },
  { key: "subject", label: "Subject" },
  { key: "teamId", label: "Team ID" },
  { key: "teamName", label: "Team Name" },
  { key: "email", label: "Email" },
  { key: "submittedBy", label: "Submitted By" },
  { key: "category", label: "Category" },
  { key: "verification", label: "Verification" },
  { key: "status", label: "Status" },
  { key: "priority", label: "Priority" },
  { key: "assigned", label: "Assigned Agent" },
  { key: "waiting", label: "Waiting" },
  { key: "updated", label: "Last Updated" },
] as const;

function AdminTicketsWorkspace({ admin }: { admin: AdminUserSession }) {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [viewMode, setViewMode] = useState<"table" | "kanban" | "split">("table");
  const [tickets, setTickets] = useState<AdminTicketRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<FilterOption[]>([]);
  const [admins, setAdmins] = useState<FilterOption[]>([]);
  const [savedFilters, setSavedFilters] = useState<Array<{ id: string; name: string; filters: Record<string, string> }>>([]);

  // Filter states
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [priority, setPriority] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [assignedAdminId, setAssignedAdminId] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("");
  const [overdue3h, setOverdue3h] = useState(searchParams.get("overdue3h") === "true");
  const [myAssigned, setMyAssigned] = useState(searchParams.get("myAssigned") === "true");
  const [unassigned, setUnassigned] = useState(searchParams.get("unassigned") === "true");
  const [sortBy, setSortBy] = useState("updatedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCloseConfirm, setBulkCloseConfirm] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Set<string>>(
    new Set(["ticketNumber", "subject", "teamId", "teamName", "category", "verification", "status", "priority", "assigned", "waiting"])
  );
  const [showColPicker, setShowColPicker] = useState(false);

  // Split-pane active ticket
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [splitReply, setSplitReply] = useState("");

  useEffect(() => {
    setStatus(searchParams.get("status") || "");
    setOverdue3h(searchParams.get("overdue3h") === "true");
    setMyAssigned(searchParams.get("myAssigned") === "true");
    setUnassigned(searchParams.get("unassigned") === "true");
  }, [searchParams]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/admin/users").then((r) => (r.ok ? r.json() : { users: [] })),
      fetch("/api/admin/saved-filters").then((r) => (r.ok ? r.json() : { filters: [] })),
    ]).then(([catData, userData, filterData]) => {
      setCategories(catData.categories || []);
      setAdmins(userData.users || []);
      setSavedFilters(filterData.filters || []);
    });
  }, []);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedQ) params.set("q", debouncedQ);
      if (status) params.set("status", status);
      if (priority) params.set("priority", priority);
      if (categoryId) params.set("categoryId", categoryId);
      if (assignedAdminId) params.set("assignedAdminId", assignedAdminId);
      if (verificationStatus) params.set("verificationStatus", verificationStatus);
      if (overdue3h) params.set("overdue3h", "true");
      if (myAssigned) params.set("myAssigned", "true");
      if (unassigned) params.set("unassigned", "true");
      params.set("sortBy", sortBy);
      params.set("sortOrder", sortOrder);
      params.set("pageSize", "50");

      const res = await fetch(`/api/admin/tickets?${params.toString()}`);
      const data = await res.json();
      setTickets(data.tickets || []);
      setTotal(data.pagination?.total || 0);
      if (!activeTicketId && data.tickets?.[0]) {
        setActiveTicketId(data.tickets[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [
    debouncedQ,
    status,
    priority,
    categoryId,
    assignedAdminId,
    verificationStatus,
    overdue3h,
    myAssigned,
    unassigned,
    sortBy,
    sortOrder,
    activeTicketId,
  ]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runBulkAction = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/admin/tickets/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketIds: Array.from(selectedIds),
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Bulk action failed", description: data.error, type: "error" });
      return;
    }
    toast({ title: `Updated ${data.updatedCount} tickets`, type: "success" });
    setSelectedIds(new Set());
    loadTickets();
  };

  const saveCurrentFilter = async () => {
    const name = window.prompt("Name for this saved filter preset:");
    if (!name?.trim()) return;
    const res = await fetch("/api/admin/saved-filters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        filters: { status, priority, categoryId, verificationStatus, overdue3h: String(overdue3h) },
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setSavedFilters((prev) => [d.filter, ...prev]);
      toast({ title: "Filter preset saved", type: "success" });
    }
  };

  const activeTicket = tickets.find((t) => t.id === activeTicketId) || tickets[0] || null;

  const sendSplitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !splitReply.trim()) return;
    const res = await fetch(`/api/admin/tickets/${activeTicket.id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: splitReply.trim(), visibility: "PUBLIC" }),
    });
    if (res.ok) {
      setSplitReply("");
      toast({ title: "Public reply sent", type: "success" });
      loadTickets();
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Ticket Management ({total})
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Search, filter, triage, and respond to participant support requests
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Layout Switcher */}
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            {[
              { id: "table", label: "Table", icon: TableIcon },
              { id: "kanban", label: "Kanban", icon: Columns3 },
              { id: "split", label: "Split Inbox", icon: PanelLeft },
            ].map((mode) => {
              const Icon = mode.icon;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id as "table" | "kanban" | "split")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === mode.id
                      ? "bg-teal-600 text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowColPicker((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Columns</span>
          </button>

          <button
            type="button"
            onClick={saveCurrentFilter}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Save Filter</span>
          </button>

          <a
            href={`/api/admin/export?format=csv${selectedIds.size > 0 ? `&ids=${Array.from(selectedIds).join(",")}` : ""}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {/* Column Picker Popover */}
      {showColPicker && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-wrap gap-3">
          {ALL_COLUMNS.map((col) => (
            <label key={col.key} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={visibleCols.has(col.key)}
                onChange={() =>
                  setVisibleCols((prev) => {
                    const next = new Set(prev);
                    if (next.has(col.key)) next.delete(col.key);
                    else next.add(col.key);
                    return next;
                  })
                }
              />
              <span>{col.label}</span>
            </label>
          ))}
        </div>
      )}

      {/* Search & Filters */}
      <search className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="h-4 w-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Search Ticket ID, Team ID, email, subject..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
          >
            <option value="">All Priorities</option>
            {Object.entries(PRIORITY_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={verificationStatus}
            onChange={(e) => setVerificationStatus(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
          >
            <option value="">All Verification</option>
            <option value="UNVERIFIED">Unverified</option>
            <option value="MANUALLY_VERIFIED">Manually Verified</option>
            <option value="INVALID">Invalid</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={overdue3h}
                onChange={(e) => setOverdue3h(e.target.checked)}
              />
              <span>Pending &gt; 3h</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={unassigned}
                onChange={(e) => setUnassigned(e.target.checked)}
              />
              <span>Unassigned</span>
            </label>
            {savedFilters.map((sf) => (
              <button
                key={sf.id}
                type="button"
                onClick={() => {
                  setStatus(sf.filters.status || "");
                  setPriority(sf.filters.priority || "");
                  setCategoryId(sf.filters.categoryId || "");
                  setVerificationStatus(sf.filters.verificationStatus || "");
                  setOverdue3h(sf.filters.overdue3h === "true");
                }}
                className="rounded-full bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-medium hover:bg-teal-100 dark:hover:bg-teal-950"
              >
                {sf.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs"
            >
              <option value="updatedAt">Sort: Last Updated</option>
              <option value="createdAt">Sort: Created</option>
              <option value="priority">Sort: Priority</option>
              <option value="status">Sort: Status</option>
            </select>
            <button
              type="button"
              onClick={() => setSortOrder((o) => (o === "asc" ? "desc" : "asc"))}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortOrder.toUpperCase()}
            </button>
          </div>
        </div>
      </search>

      {/* Bulk Actions Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs dark:border-teal-800 dark:bg-teal-950/40">
          <span className="font-semibold text-[var(--text-primary)]">
            {selectedIds.size} ticket(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              onChange={(e) => {
                if (e.target.value) runBulkAction({ action: "ASSIGN", assignedAdminId: e.target.value });
                e.target.value = "";
              }}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
            >
              <option value="">Assign to Agent...</option>
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName}
                </option>
              ))}
            </select>

            <select
              onChange={(e) => {
                if (e.target.value) runBulkAction({ action: "STATUS", status: e.target.value });
                e.target.value = "";
              }}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
            >
              <option value="">Change Status...</option>
              {Object.entries(STATUS_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>

            <select
              onChange={(e) => {
                if (e.target.value) runBulkAction({ action: "PRIORITY", priority: e.target.value });
                e.target.value = "";
              }}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
            >
              <option value="">Change Priority...</option>
              {Object.entries(PRIORITY_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setBulkCloseConfirm(true)}
              className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 font-semibold text-white"
            >
              Close Selected
            </button>
          </div>
        </div>
      )}

      {/* Workspace Views */}
      {loading ? (
        <div className="h-72 rounded-2xl bg-[var(--bg-muted)] animate-pulse" />
      ) : viewMode === "table" ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={tickets.length > 0 && selectedIds.size === tickets.length}
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? new Set(tickets.map((t) => t.id)) : new Set()
                      )
                    }
                  />
                </th>
                {visibleCols.has("ticketNumber") && <th className="px-3 py-3">Ticket ID</th>}
                {visibleCols.has("subject") && <th className="px-3 py-3">Subject</th>}
                {visibleCols.has("teamId") && <th className="px-3 py-3">Team ID</th>}
                {visibleCols.has("teamName") && <th className="px-3 py-3">Team Name</th>}
                {visibleCols.has("email") && <th className="px-3 py-3">Email</th>}
                {visibleCols.has("submittedBy") && <th className="px-3 py-3">Submitted By</th>}
                {visibleCols.has("category") && <th className="px-3 py-3">Category</th>}
                {visibleCols.has("verification") && <th className="px-3 py-3">Verification</th>}
                {visibleCols.has("status") && <th className="px-3 py-3">Status</th>}
                {visibleCols.has("priority") && <th className="px-3 py-3">Priority</th>}
                {visibleCols.has("assigned") && <th className="px-3 py-3">Assigned</th>}
                {visibleCols.has("waiting") && <th className="px-3 py-3">Waiting</th>}
                {visibleCols.has("updated") && <th className="px-3 py-3">Updated (IST)</th>}
                <th className="px-3 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {tickets.map((t) => (
                <tr key={t.id} className="hover:bg-[var(--bg-muted)]/40">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Select ${t.ticketNumber}`}
                      checked={selectedIds.has(t.id)}
                      onChange={() => toggleSelect(t.id)}
                    />
                  </td>
                  {visibleCols.has("ticketNumber") && (
                    <td className="px-3 py-3 font-mono font-bold whitespace-nowrap">
                      <Link
                        href={`/admin/tickets/${t.id}`}
                        className="text-teal-600 dark:text-teal-400 hover:underline"
                      >
                        {t.ticketNumber}
                      </Link>
                    </td>
                  )}
                  {visibleCols.has("subject") && (
                    <td className="px-3 py-3 max-w-[220px] truncate font-medium text-[var(--text-primary)]">
                      {t.subject}
                    </td>
                  )}
                  {visibleCols.has("teamId") && (
                    <td className="px-3 py-3 font-mono whitespace-nowrap">
                      {t.participant.teamIdCode || "No Team ID"}
                    </td>
                  )}
                  {visibleCols.has("teamName") && (
                    <td className="px-3 py-3 whitespace-nowrap">{t.submittedTeamName}</td>
                  )}
                  {visibleCols.has("email") && (
                    <td className="px-3 py-3 whitespace-nowrap">{t.participant.email || "—"}</td>
                  )}
                  {visibleCols.has("submittedBy") && (
                    <td className="px-3 py-3 whitespace-nowrap">{t.submittedByName}</td>
                  )}
                  {visibleCols.has("category") && (
                    <td className="px-3 py-3 whitespace-nowrap">{t.category.name}</td>
                  )}
                  {visibleCols.has("verification") && (
                    <td className="px-3 py-3 whitespace-nowrap">
                      <VerificationBadge status={t.participant.verificationStatus} />
                    </td>
                  )}
                  {visibleCols.has("status") && (
                    <td className="px-3 py-3 whitespace-nowrap">
                      <StatusBadge status={t.status} />
                    </td>
                  )}
                  {visibleCols.has("priority") && (
                    <td className="px-3 py-3 whitespace-nowrap">
                      <PriorityBadge priority={t.priority} />
                    </td>
                  )}
                  {visibleCols.has("assigned") && (
                    <td className="px-3 py-3 whitespace-nowrap">
                      {t.assignedAdmin?.fullName || (
                        <span className="text-[var(--text-secondary)] italic">Unassigned</span>
                      )}
                    </td>
                  )}
                  {visibleCols.has("waiting") && (
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          t.sla.isOverdue
                            ? "text-rose-600 dark:text-rose-400"
                            : t.sla.isApproaching
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-[var(--text-secondary)]"
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {t.sla.ageLabel}
                      </span>
                    </td>
                  )}
                  {visibleCols.has("updated") && (
                    <td className="px-3 py-3 whitespace-nowrap text-[var(--text-secondary)]">
                      {formatIST(t.updatedAt)}
                    </td>
                  )}
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <Link
                      href={`/admin/tickets/${t.id}`}
                      className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-semibold hover:bg-[var(--bg-muted)]"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : viewMode === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {(Object.keys(STATUS_LABELS) as TicketStatus[]).map((st) => {
            const colTickets = tickets.filter((t) => t.status === st);
            return (
              <div
                key={st}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <StatusBadge status={st} />
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    {colTickets.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colTickets.map((t) => (
                    <Link
                      key={t.id}
                      href={`/admin/tickets/${t.id}`}
                      className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-xs hover:border-teal-500 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] font-bold text-teal-600 dark:text-teal-400">
                          {t.ticketNumber}
                        </span>
                        <PriorityBadge priority={t.priority} />
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-[var(--text-primary)] line-clamp-2">
                        {t.subject}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)] truncate">
                        {t.submittedTeamName}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Split-pane Inbox View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] max-h-[70vh] overflow-y-auto">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTicketId(t.id)}
                className={`w-full text-left p-4 hover:bg-[var(--bg-muted)]/50 transition-colors ${
                  activeTicket?.id === t.id ? "bg-teal-50/60 dark:bg-teal-950/30" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                    {t.ticketNumber}
                  </span>
                  <StatusBadge status={t.status} />
                </div>
                <p className="mt-1 text-xs font-semibold text-[var(--text-primary)] truncate">
                  {t.subject}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {t.submittedTeamName} · {t.category.name}
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            {activeTicket ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold">{activeTicket.ticketNumber}</span>
                      <StatusBadge status={activeTicket.status} />
                      <PriorityBadge priority={activeTicket.priority} />
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[var(--text-primary)]">
                      {activeTicket.subject}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {activeTicket.submittedByName} ({activeTicket.submittedTeamName}) ·{" "}
                      {formatIST(activeTicket.createdAt)}
                    </p>
                  </div>
                  <Link
                    href={`/admin/tickets/${activeTicket.id}`}
                    className="rounded-xl bg-[#0f294a] dark:bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                  >
                    Full Workspace
                  </Link>
                </div>

                <form onSubmit={sendSplitReply} className="space-y-3">
                  <textarea
                    rows={4}
                    value={splitReply}
                    onChange={(e) => setSplitReply(e.target.value)}
                    placeholder={`Quick public reply as ${admin.fullName}...`}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={!splitReply.trim()}
                    className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Send Public Reply
                  </button>
                </form>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-secondary)] text-center py-12">
                Select a ticket from the inbox list.
              </p>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={bulkCloseConfirm}
        title={`Close ${selectedIds.size} selected ticket(s)?`}
        description="Closing tickets marks them as formally completed. Participants can still request reopening if enabled."
        confirmLabel="Close Tickets"
        destructive
        onConfirm={() => {
          setBulkCloseConfirm(false);
          runBulkAction({ action: "CLOSE" });
        }}
        onCancel={() => setBulkCloseConfirm(false)}
      />
    </div>
  );
}

export default function AdminTicketsPage() {
  return <AdminShell>{(admin) => <AdminTicketsWorkspace admin={admin} />}</AdminShell>;
}
