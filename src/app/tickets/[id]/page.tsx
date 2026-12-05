"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Paperclip,
  Send,
  ShieldCheck,
  RotateCcw,
  Clock,
  FileText,
  User,
} from "lucide-react";
import { ParticipantHeader, ParticipantInfo } from "@/components/participant/participant-header";
import { StatusBadge } from "@/components/ui/badges";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatIST } from "@/lib/time";
import { TEAM_LEADER_LABELS } from "@/lib/constants";
import { TeamLeaderStatus, TicketStatus } from "@prisma/client";

interface TicketAttachmentItem {
  id: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
}

interface TicketMessageItem {
  id: string;
  senderType: "PARTICIPANT" | "ADMIN" | "SYSTEM";
  senderLabel: string;
  body: string;
  createdAt: string;
  attachments: TicketAttachmentItem[];
}

interface ActivityItem {
  id: string;
  actorType: string;
  action: string;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
}

interface TicketDetail {
  id: string;
  ticketNumber: string;
  subject: string;
  status: TicketStatus;
  submittedTeamName: string;
  submittedByName: string;
  teamLeaderStatus: TeamLeaderStatus;
  createdAt: string;
  updatedAt: string;
  category: { id: string; name: string };
  messages: TicketMessageItem[];
  activityLogs: ActivityItem[];
}

export default function ParticipantTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();

  const [participant, setParticipant] = useState<ParticipantInfo | null>(null);
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [allowReopen, setAllowReopen] = useState(true);
  const [loading, setLoading] = useState(true);

  const [replyBody, setReplyBody] = useState("");
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [reopenDialogOpen, setReopenDialogOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, ticketRes] = await Promise.all([
        fetch("/api/participant/me"),
        fetch(`/api/participant/tickets/${params.id}`),
      ]);
      if (!meRes.ok) {
        router.replace("/");
        return;
      }
      const meData = await meRes.json();
      setParticipant(meData.participant);

      if (ticketRes.status === 404 || ticketRes.status === 403) {
        router.replace("/dashboard");
        return;
      }
      const tData = await ticketRes.json();
      setTicket(tData.ticket);
      setAllowReopen(Boolean(tData.allowTicketReopening));
    } finally {
      setLoading(false);
    }
  }, [params.id, router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyBody.trim() || !ticket) return;

    setSending(true);
    try {
      const formData = new FormData();
      formData.append("body", replyBody.trim());
      for (const f of replyFiles) {
        formData.append("attachments", f);
      }
      const res = await fetch(`/api/participant/tickets/${ticket.id}/messages`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Reply failed", description: data.error, type: "error" });
        return;
      }
      setReplyBody("");
      setReplyFiles([]);
      toast({ title: "Message sent", type: "success" });
      await loadData();
    } finally {
      setSending(false);
    }
  };

  const handleReopen = async () => {
    if (!ticket) return;
    setReopenDialogOpen(false);
    const res = await fetch(`/api/participant/tickets/${ticket.id}/reopen`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Cannot reopen ticket", description: data.error, type: "error" });
      return;
    }
    toast({ title: "Ticket reopened", type: "success" });
    await loadData();
  };

  if (loading || !participant || !ticket) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] p-8">
        <div className="mx-auto max-w-5xl space-y-4 animate-pulse">
          <div className="h-12 rounded-xl bg-[var(--bg-muted)]" />
          <div className="h-40 rounded-2xl bg-[var(--bg-muted)]" />
          <div className="h-72 rounded-2xl bg-[var(--bg-muted)]" />
        </div>
      </div>
    );
  }

  const canReopen =
    allowReopen && (ticket.status === "RESOLVED" || ticket.status === "CLOSED");

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <ParticipantHeader participant={participant} />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to My Tickets
          </Link>

          {canReopen && (
            <button
              type="button"
              onClick={() => setReopenDialogOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Request Reopening
            </button>
          )}
        </div>

        {/* Header Info Card */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono text-sm font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-1 rounded-md">
                  {ticket.ticketNumber}
                </span>
                <StatusBadge status={ticket.status} />
                <span className="text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-muted)] px-2.5 py-1 rounded-md">
                  {ticket.category.name}
                </span>
              </div>
              <h1 className="mt-3 text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                {ticket.subject}
              </h1>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[var(--border-subtle)] text-xs">
            <div>
              <dt className="text-[var(--text-secondary)]">Team Name</dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {ticket.submittedTeamName}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-secondary)]">Submitted By</dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {ticket.submittedByName}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-secondary)]">Team Leader Status</dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {TEAM_LEADER_LABELS[ticket.teamLeaderStatus]}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-secondary)]">Created / Updated (IST)</dt>
              <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                {formatIST(ticket.createdAt)}
                <div className="text-[var(--text-secondary)]">
                  Updated: {formatIST(ticket.updatedAt)}
                </div>
              </dd>
            </div>
          </dl>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Conversation Timeline */}
          <div className="lg:col-span-2 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Conversation</h2>

            <div className="space-y-4">
              {ticket.messages.map((m) => {
                const isSupport = m.senderType === "ADMIN";
                return (
                  <div
                    key={m.id}
                    className={`rounded-2xl border p-5 ${
                      isSupport
                        ? "border-teal-200 bg-teal-50/40 dark:border-teal-900 dark:bg-teal-950/20"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        {isSupport ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0f294a] dark:bg-teal-700 px-3 py-1 text-xs font-semibold text-white">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            HealthHack Support Team
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                            <User className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                            {m.senderLabel}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {formatIST(m.createdAt)}
                      </span>
                    </div>

                    <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                      {m.body}
                    </p>

                    {m.attachments.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-[var(--border-subtle)]">
                        {m.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={`/api/attachments/${att.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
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

            {/* Follow-up Reply Form */}
            {ticket.status !== "CLOSED" ? (
              <form
                onSubmit={handleReply}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
              >
                <label
                  htmlFor="replyBody"
                  className="block text-sm font-semibold text-[var(--text-primary)]"
                >
                  Add a Follow-Up Message
                </label>
                <textarea
                  id="replyBody"
                  rows={4}
                  maxLength={5000}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Provide additional information or reply to the support team..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-sm text-[var(--text-primary)]"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>Attach Files ({replyFiles.length}/3)</span>
                    <input
                      type="file"
                      multiple
                      accept=".png,.jpg,.jpeg,.pdf"
                      onChange={(e) =>
                        setReplyFiles(Array.from(e.target.files || []).slice(0, 3))
                      }
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={sending || replyBody.trim().length < 2}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    <Send className="h-4 w-4" />
                    <span>{sending ? "Sending..." : "Send Reply"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-4 text-sm text-[var(--text-secondary)]">
                This ticket is currently <strong>Closed</strong>.{" "}
                {canReopen && "You can request to reopen it using the button above."}
              </div>
            )}
          </div>

          {/* Public Activity Timeline */}
          <aside className="space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Activity Timeline</h2>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <ol className="space-y-4 border-l-2 border-[var(--border-subtle)] pl-4">
                {ticket.activityLogs.map((log) => (
                  <li key={log.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-teal-500 ring-4 ring-[var(--bg-surface)]" />
                    <p className="font-semibold text-[var(--text-primary)]">
                      {log.action === "TICKET_CREATED" && "Ticket created"}
                      {log.action === "PUBLIC_REPLY_SENT" && "Support team replied"}
                      {log.action === "PARTICIPANT_REPLIED" && "You sent a follow-up message"}
                      {log.action === "STATUS_CHANGED" &&
                        `Status changed: ${log.oldValue} → ${log.newValue}`}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[var(--text-secondary)]">
                      <Clock className="h-3 w-3" />
                      {formatIST(log.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </div>
      </main>

      <ConfirmDialog
        open={reopenDialogOpen}
        title="Reopen this support ticket?"
        description="Reopening will notify the HealthHack support team that you need further assistance on this query."
        confirmLabel="Reopen Ticket"
        onConfirm={handleReopen}
        onCancel={() => setReopenDialogOpen(false)}
      />
    </div>
  );
}
