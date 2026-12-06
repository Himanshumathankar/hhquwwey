"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Send,
  Lock,
  Globe,
  UserCheck,
  AlertTriangle,
  Clock,
  FileText,
  Tag,
  Link2,
  X,
} from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { useAdminContext } from "@/components/admin/admin-context";
import { PriorityBadge, StatusBadge, VerificationBadge } from "@/components/ui/badges";
import { useToast } from "@/components/ui/toast";
import { formatIST } from "@/lib/time";
import {
  PERMISSIONS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  TEAM_LEADER_LABELS,
} from "@/lib/constants";
import {
  TeamLeaderStatus,
  TicketPriority,
  TicketStatus,
  VerificationStatus,
} from "@prisma/client";

interface TicketFull {
  id: string;
  ticketNumber: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  submittedTeamName: string;
  submittedByName: string;
  teamLeaderStatus: TeamLeaderStatus;
  isEscalated: boolean;
  createdAt: string;
  updatedAt: string;
  firstRespondedAt: string | null;
  category: { id: string; name: string };
  department: { id: string; name: string } | null;
  assignedAdmin: { id: string; fullName: string; email: string } | null;
  duplicateOf: { id: string; ticketNumber: string; subject: string } | null;
  participant: {
    id: string;
    hasTeamId: boolean;
    teamIdCode: string | null;
    email: string | null;
    teamName: string | null;
    verificationStatus: VerificationStatus;
  };
  messages: Array<{
    id: string;
    senderType: "PARTICIPANT" | "ADMIN" | "SYSTEM";
    visibility: "PUBLIC" | "INTERNAL";
    senderName: string;
    body: string;
    createdAt: string;
    attachments: Array<{ id: string; originalFilename: string }>;
  }>;
  activityLogs: Array<{
    id: string;
    actorName: string;
    action: string;
    oldValue: string | null;
    newValue: string | null;
    createdAt: string;
  }>;
  tags: Array<{ id: string; name: string }>;
  sla: {
    ageLabel: string;
    firstResponseLabel: string;
    isOverdue: boolean;
    isApproaching: boolean;
    remainingLabel: string;
    overdueLabel: string;
  };
}

function TicketWorkspaceInner({ admin }: { admin: AdminUserSession }) {
  const params = useParams<{ id: string }>();
  const { toast } = useToast();
  const { categories, departments, admins } = useAdminContext();

  const [ticket, setTicket] = useState<TicketFull | null>(null);
  const [otherTickets, setOtherTickets] = useState<Array<{ id: string; ticketNumber: string; subject: string; status: TicketStatus }>>([]);
  const [navTickets, setNavTickets] = useState<Array<{ id: string; ticketNumber: string; subject: string; status: TicketStatus }>>([]);
  const [navQuery, setNavQuery] = useState("");

  const [editorMode, setEditorMode] = useState<"PUBLIC" | "INTERNAL">("PUBLIC");
  const [replyBody, setReplyBody] = useState("");
  const [replyStatus, setReplyStatus] = useState<string>("");
  const [sending, setSending] = useState(false);

  const [newTag, setNewTag] = useState("");
  const [duplicateIdInput, setDuplicateIdInput] = useState("");

  const perms = new Set(admin.permissions);
  const can = (p: string) => perms.has(p);

  const loadTicket = useCallback(async () => {
    const res = await fetch(`/api/admin/tickets/${params.id}`);
    if (res.ok) {
      const data = await res.json();
      setTicket(data.ticket);
      setOtherTickets(data.otherTickets || []);
    }
  }, [params.id]);

  useEffect(() => {
    loadTicket();
    fetch("/api/admin/tickets?pageSize=25")
      .then((r) => (r.ok ? r.json() : { tickets: [] }))
      .then((t) => setNavTickets(t.tickets || []));

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadTicket();
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [loadTicket]);

  const patchTicket = async (payload: Record<string, unknown>, successMsg?: string) => {
    if (!ticket) return;
    const previousTicket = ticket;

    // Optimistic UI update for instant feedback
    setTicket((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      if (typeof payload.status === "string") next.status = payload.status as TicketStatus;
      if (typeof payload.priority === "string") next.priority = payload.priority as TicketPriority;
      if (typeof payload.isEscalated === "boolean") next.isEscalated = payload.isEscalated;
      if (typeof payload.categoryId === "string") {
        const cat = categories.find((c) => c.id === payload.categoryId);
        if (cat) next.category = cat;
      }
      if (payload.departmentId !== undefined) {
        const dept = departments.find((d) => d.id === payload.departmentId) || null;
        next.department = dept;
      }
      if (payload.assignedAdminId !== undefined) {
        const ag = admins.find((a) => a.id === payload.assignedAdminId);
        next.assignedAdmin = ag ? { id: ag.id, fullName: ag.fullName, email: "" } : null;
      }
      return next;
    });

    const res = await fetch(`/api/admin/tickets/${ticket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setTicket(previousTicket);
      toast({ title: "Update failed", description: data.error, type: "error" });
      return;
    }

    if (data.ticket) {
      setTicket((prev) =>
        prev
          ? {
              ...prev,
              status: data.ticket.status,
              priority: data.ticket.priority,
              isEscalated: data.ticket.isEscalated,
              category: data.ticket.category,
              department: data.ticket.department,
              assignedAdmin: data.ticket.assignedAdmin,
              tags: data.ticket.tags || prev.tags,
              activityLogs: data.ticket.activityLogs || prev.activityLogs,
              updatedAt: data.ticket.updatedAt,
            }
          : prev
      );
    }
    if (successMsg) toast({ title: successMsg, type: "success" });
  };

  const handleClaim = async () => {
    if (!ticket) return;
    const res = await fetch(`/api/admin/tickets/${ticket.id}/claim`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Claim conflict", description: data.error, type: "error" });
      await loadTicket();
      return;
    }
    toast({ title: "Ticket claimed", type: "success" });
    await loadTicket();
  };

  const handleVerifyParticipant = async (status: VerificationStatus) => {
    if (!ticket) return;
    const res = await fetch(`/api/admin/participants/${ticket.participant.id}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verificationStatus: status }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Verification update failed", description: data.error, type: "error" });
      return;
    }
    toast({ title: "Participant verification updated", type: "success" });
    await loadTicket();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !replyBody.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/admin/tickets/${ticket.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: replyBody.trim(),
          visibility: editorMode,
          ...(replyStatus ? { newStatus: replyStatus } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to post message", description: data.error, type: "error" });
        return;
      }
      setReplyBody("");
      setReplyStatus("");
      toast({
        title: editorMode === "PUBLIC" ? "Public reply sent" : "Internal note added",
        type: "success",
      });
      await loadTicket();
    } finally {
      setSending(false);
    }
  };

  if (!ticket) {
    return <div className="h-96 rounded-2xl bg-[var(--bg-muted)] animate-pulse" />;
  }

  const filteredNav = navQuery.trim()
    ? navTickets.filter(
        (n) =>
          n.ticketNumber.toLowerCase().includes(navQuery.toLowerCase()) ||
          n.subject.toLowerCase().includes(navQuery.toLowerCase())
      )
    : navTickets;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/admin/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Tickets
        </Link>

        <div className="flex items-center gap-2">
          {!ticket.assignedAdmin && can(PERMISSIONS.TICKETS_CLAIM) && (
            <button
              type="button"
              onClick={handleClaim}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Claim Ticket
            </button>
          )}
          {can(PERMISSIONS.TICKETS_ESCALATE) && (
            <button
              type="button"
              onClick={() =>
                patchTicket(
                  { isEscalated: !ticket.isEscalated },
                  ticket.isEscalated ? "Escalation cleared" : "Ticket escalated"
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                ticket.isEscalated
                  ? "border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {ticket.isEscalated ? "Escalated" : "Escalate"}
            </button>
          )}
        </div>
      </div>

      {/* Three-column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Column: Ticket Navigation */}
        <aside className="hidden xl:block xl:col-span-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden h-fit max-h-[82vh] flex flex-col">
          <div className="p-3 border-b border-[var(--border-subtle)]">
            <input
              type="search"
              placeholder="Quick filter tickets..."
              value={navQuery}
              onChange={(e) => setNavQuery(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs"
            />
          </div>
          <div className="divide-y divide-[var(--border-subtle)] overflow-y-auto max-h-[70vh]">
            {filteredNav.map((n) => (
              <Link
                key={n.id}
                href={`/admin/tickets/${n.id}`}
                className={`block p-3 text-xs hover:bg-[var(--bg-muted)]/50 ${
                  n.id === ticket.id ? "bg-teal-50/70 dark:bg-teal-950/40" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                    {n.ticketNumber}
                  </span>
                  <StatusBadge status={n.status} />
                </div>
                <p className="mt-1 truncate font-medium text-[var(--text-primary)]">{n.subject}</p>
              </Link>
            ))}
          </div>
        </aside>

        {/* Centre Column: Conversation + Editor */}
        <section className="xl:col-span-6 space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-teal-700 dark:text-teal-300">
                {ticket.ticketNumber}
              </span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              {ticket.isEscalated && (
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                  Escalated
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-lg sm:text-xl font-bold text-[var(--text-primary)]">
              {ticket.subject}
            </h1>
            {ticket.duplicateOf && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                Linked as duplicate of{" "}
                <Link href={`/admin/tickets/${ticket.duplicateOf.id}`} className="underline font-mono">
                  {ticket.duplicateOf.ticketNumber}
                </Link>
              </p>
            )}
          </div>

          {/* Messages */}
          <div className="space-y-3">
            {ticket.messages.map((m) => {
              const isInternal = m.visibility === "INTERNAL";
              const isAdmin = m.senderType === "ADMIN";
              return (
                <div
                  key={m.id}
                  className={`rounded-2xl border p-4 ${
                    isInternal
                      ? "border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30"
                      : isAdmin
                        ? "border-teal-200 bg-teal-50/40 dark:border-teal-900 dark:bg-teal-950/20"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">{m.senderName}</span>
                      {isInternal ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-950 dark:bg-amber-900 dark:text-amber-200">
                          <Lock className="h-3 w-3" />
                          Internal Note (Private)
                        </span>
                      ) : isAdmin ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-900 dark:bg-teal-900 dark:text-teal-200">
                          <Globe className="h-3 w-3" />
                          Public Reply
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--text-secondary)]">Participant</span>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {formatIST(m.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {m.body}
                  </p>

                  {m.attachments.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      {m.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={`/api/attachments/${att.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs hover:bg-[var(--bg-muted)]"
                        >
                          <FileText className="h-3.5 w-3.5 text-teal-600" />
                          <span>{att.originalFilename}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Response Editor (Public Reply vs Amber Internal Note) */}
          {(can(PERMISSIONS.TICKETS_REPLY_PUBLIC) || can(PERMISSIONS.TICKETS_ADD_INTERNAL_NOTE)) && (
            <form
              onSubmit={handleSendMessage}
              className={`rounded-2xl border p-5 space-y-3 transition-colors ${
                editorMode === "INTERNAL"
                  ? "border-amber-400 bg-amber-50/90 dark:border-amber-700 dark:bg-amber-950/40"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              }`}
            >
              <div className="flex items-center gap-2">
                {can(PERMISSIONS.TICKETS_REPLY_PUBLIC) && (
                  <button
                    type="button"
                    onClick={() => setEditorMode("PUBLIC")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      editorMode === "PUBLIC"
                        ? "bg-teal-600 text-white"
                        : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Public Reply
                  </button>
                )}
                {can(PERMISSIONS.TICKETS_ADD_INTERNAL_NOTE) && (
                  <button
                    type="button"
                    onClick={() => setEditorMode("INTERNAL")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      editorMode === "INTERNAL"
                        ? "bg-amber-500 text-slate-950"
                        : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Internal Note (Private)
                  </button>
                )}
              </div>

              {editorMode === "INTERNAL" && (
                <p className="text-[11px] font-medium text-amber-900 dark:text-amber-200">
                  Internal notes are strictly private to the organising committee and never shown to
                  participants.
                </p>
              )}

              <textarea
                rows={4}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={
                  editorMode === "PUBLIC"
                    ? "Write a public response to the participant..."
                    : "Write a private internal note for the support team..."
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                {editorMode === "PUBLIC" && can(PERMISSIONS.TICKETS_CHANGE_STATUS) ? (
                  <select
                    value={replyStatus}
                    onChange={(e) => setReplyStatus(e.target.value)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
                  >
                    <option value="">Keep status / auto In Progress</option>
                    {Object.entries(STATUS_LABELS).map(([k, l]) => (
                      <option key={k} value={k}>
                        Set status: {l}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div />
                )}

                <button
                  type="submit"
                  disabled={sending || !replyBody.trim()}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 ${
                    editorMode === "INTERNAL"
                      ? "bg-amber-600 hover:bg-amber-700"
                      : "bg-teal-600 hover:bg-teal-700"
                  }`}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {sending
                      ? "Saving..."
                      : editorMode === "INTERNAL"
                        ? "Save Internal Note"
                        : "Send Public Reply"}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right Column: Ticket Properties & History */}
        <aside className="xl:col-span-3 space-y-4">
          {/* SLA 3-hour Response Monitor */}
          <div
            className={`rounded-2xl border p-4 text-xs space-y-2 ${
              ticket.sla.isOverdue
                ? "border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            }`}
          >
            <p className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-teal-600" />
              3-Hour Response Monitor
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[var(--text-secondary)]">Ticket Age</span>
                <p className="font-semibold text-[var(--text-primary)]">{ticket.sla.ageLabel}</p>
              </div>
              <div>
                <span className="text-[var(--text-secondary)]">First Response</span>
                <p className="font-semibold text-[var(--text-primary)]">
                  {ticket.sla.firstResponseLabel}
                </p>
              </div>
              <div className="col-span-2">
                <span className="text-[var(--text-secondary)]">Target Status</span>
                <p
                  className={`font-semibold ${
                    ticket.sla.isOverdue
                      ? "text-rose-700 dark:text-rose-300"
                      : "text-teal-700 dark:text-teal-300"
                  }`}
                >
                  {ticket.sla.isOverdue
                    ? `Overdue by ${ticket.sla.overdueLabel}`
                    : ticket.sla.remainingLabel}
                </p>
              </div>
            </div>
          </div>

          {/* Properties & Controls */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
            <h2 className="font-bold text-sm text-[var(--text-primary)]">Ticket Properties</h2>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Status</label>
              <select
                disabled={!can(PERMISSIONS.TICKETS_CHANGE_STATUS)}
                value={ticket.status}
                onChange={(e) => patchTicket({ status: e.target.value }, "Status updated")}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2"
              >
                {Object.entries(STATUS_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Priority</label>
              <select
                disabled={!can(PERMISSIONS.TICKETS_CHANGE_PRIORITY)}
                value={ticket.priority}
                onChange={(e) => patchTicket({ priority: e.target.value }, "Priority updated")}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2"
              >
                {Object.entries(PRIORITY_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Category</label>
              <select
                disabled={!can(PERMISSIONS.TICKETS_CHANGE_CATEGORY)}
                value={ticket.category.id}
                onChange={(e) => patchTicket({ categoryId: e.target.value }, "Category updated")}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Assigned Agent</label>
              <select
                disabled={!can(PERMISSIONS.TICKETS_ASSIGN)}
                value={ticket.assignedAdmin?.id || ""}
                onChange={(e) =>
                  patchTicket(
                    { assignedAdminId: e.target.value || null },
                    "Assignment updated"
                  )
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2"
              >
                <option value="">Unassigned</option>
                {admins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Department</label>
              <select
                disabled={!can(PERMISSIONS.TICKETS_ASSIGN)}
                value={ticket.department?.id || ""}
                onChange={(e) =>
                  patchTicket({ departmentId: e.target.value || null }, "Department updated")
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2"
              >
                <option value="">No Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Participant Verification */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Participant Identity</span>
                <VerificationBadge status={ticket.participant.verificationStatus} />
              </div>
              <p className="font-mono text-[var(--text-primary)]">
                {ticket.participant.hasTeamId
                  ? `Team ID: ${ticket.participant.teamIdCode}`
                  : "No Team ID Provided"}
              </p>
              {ticket.participant.email && (
                <p className="text-[var(--text-primary)] break-all">{ticket.participant.email}</p>
              )}
              <p className="text-[var(--text-secondary)]">
                Team: <strong className="text-[var(--text-primary)]">{ticket.submittedTeamName}</strong>
              </p>
              <p className="text-[var(--text-secondary)]">
                Leader: {TEAM_LEADER_LABELS[ticket.teamLeaderStatus]}
              </p>

              {can(PERMISSIONS.PARTICIPANTS_VERIFY) && (
                <select
                  aria-label="Update verification status"
                  value={ticket.participant.verificationStatus}
                  onChange={(e) =>
                    handleVerifyParticipant(e.target.value as VerificationStatus)
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5"
                >
                  <option value="UNVERIFIED">Mark Unverified</option>
                  <option value="MANUALLY_VERIFIED">Mark Manually Verified</option>
                  <option value="INVALID">Mark Invalid</option>
                </select>
              )}
            </div>

            {/* Tags */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <span className="text-[var(--text-secondary)] flex items-center gap-1">
                <Tag className="h-3.5 w-3.5" /> Tags
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ticket.tags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px]"
                  >
                    {tag.name}
                    <button
                      type="button"
                      onClick={() => patchTicket({ removeTagId: tag.id })}
                      aria-label={`Remove tag ${tag.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="Add tag..."
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newTag.trim()) {
                      patchTicket({ addTag: newTag.trim() }, "Tag added");
                      setNewTag("");
                    }
                  }}
                  className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 font-semibold"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Duplicate Link */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
              <span className="text-[var(--text-secondary)] flex items-center gap-1">
                <Link2 className="h-3.5 w-3.5" /> Link Duplicate Ticket ID
              </span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="Target internal ID..."
                  value={duplicateIdInput}
                  onChange={(e) => setDuplicateIdInput(e.target.value)}
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    patchTicket({ duplicateOfId: duplicateIdInput.trim() || null }, "Duplicate link updated");
                    setDuplicateIdInput("");
                  }}
                  className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 font-semibold"
                >
                  Link
                </button>
              </div>
            </div>
          </div>

          {/* Other Tickets by Same Participant */}
          {otherTickets.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs space-y-2">
              <h3 className="font-bold text-[var(--text-primary)]">
                Other Tickets by Participant
              </h3>
              <div className="space-y-1.5">
                {otherTickets.map((ot) => (
                  <Link
                    key={ot.id}
                    href={`/admin/tickets/${ot.id}`}
                    className="block rounded-lg bg-[var(--bg-muted)]/60 p-2 hover:bg-[var(--bg-muted)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold">{ot.ticketNumber}</span>
                      <StatusBadge status={ot.status} />
                    </div>
                    <p className="truncate mt-0.5 text-[var(--text-secondary)]">{ot.subject}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Complete Ticket History */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs space-y-3">
            <h3 className="font-bold text-[var(--text-primary)]">Ticket History</h3>
            <ol className="space-y-2.5 border-l-2 border-[var(--border-subtle)] pl-3">
              {ticket.activityLogs.map((log) => (
                <li key={log.id} className="text-[11px]">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {log.actorName} · {log.action.replace(/_/g, " ").toLowerCase()}
                  </p>
                  {(log.oldValue || log.newValue) && (
                    <p className="text-[var(--text-secondary)]">
                      {log.oldValue ? `${log.oldValue} → ` : ""}
                      {log.newValue}
                    </p>
                  )}
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    {formatIST(log.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function AdminTicketDetailPage() {
  return <AdminShell>{(admin) => <TicketWorkspaceInner admin={admin} />}</AdminShell>;
}
