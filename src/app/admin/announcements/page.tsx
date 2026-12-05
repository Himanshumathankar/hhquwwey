"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Megaphone, Pin, Trash2, Send } from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { useToast } from "@/components/ui/toast";
import { formatIST } from "@/lib/time";

interface AdminAnnouncementRow {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  isPublished: boolean;
  createdAt: string;
  createdBy: { fullName: string } | null;
  _count: { reads: number };
}

function AnnouncementsAdminContent({ admin }: { admin: AdminUserSession }) {
  const { toast } = useToast();
  const [items, setItems] = useState<AdminAnnouncementRow[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canEdit = admin.role.slug !== "read-only-viewer";

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/announcements");
    if (res.ok) {
      const d = await res.json();
      setItems(d.announcements || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), isPinned, isPublished: true }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast({ title: "Failed to publish", description: d.error, type: "error" });
        return;
      }
      setTitle("");
      setBody("");
      setIsPinned(false);
      toast({
        title: "Announcement published",
        description: "Teams will see this popup when they open their dashboard.",
        type: "success",
      });
      load();
    } finally {
      setSubmitting(false);
    }
  };

  const togglePublished = async (a: AdminAnnouncementRow) => {
    await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, isPublished: !a.isPublished }),
    });
    load();
  };

  const togglePinned = async (a: AdminAnnouncementRow) => {
    await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, isPinned: !a.isPinned }),
    });
    load();
  };

  const deleteAnnouncement = async (id: string) => {
    await fetch(`/api/admin/announcements?id=${id}`, { method: "DELETE" });
    toast({ title: "Announcement deleted", type: "info" });
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">
          Team Announcements
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Broadcast announcements to all teams. Published announcements pop up on team login until
          marked as read.
        </p>
      </div>

      {canEdit && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4"
        >
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-teal-600" />
            Send New Announcement
          </h2>

          <div className="space-y-3">
            <input
              type="text"
              required
              maxLength={150}
              placeholder="Announcement title (e.g. Round 1 Review Schedule Updated)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm"
            />
            <textarea
              rows={4}
              required
              maxLength={3000}
              placeholder="Write the announcement details for all HealthHack 2027 teams..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <span>Pin to top of announcements</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-5 py-2.5 text-xs font-semibold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? "Publishing..." : "Publish Announcement"}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
            No announcements sent yet.
          </div>
        ) : (
          items.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-[var(--text-primary)]">{a.title}</h3>
                    {a.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                        <Pin className="h-3 w-3" /> Pinned
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        a.isPublished
                          ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {a.isPublished ? "Published" : "Unpublished"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    By {a.createdBy?.fullName || "Committee"} · {formatIST(a.createdAt)} ·{" "}
                    <strong>{a._count.reads}</strong> team(s) read
                  </p>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => togglePinned(a)}
                      className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 hover:bg-[var(--bg-muted)]"
                    >
                      {a.isPinned ? "Unpin" : "Pin"}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePublished(a)}
                      className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 hover:bg-[var(--bg-muted)]"
                    >
                      {a.isPublished ? "Unpublish" : "Publish"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAnnouncement(a.id)}
                      aria-label="Delete announcement"
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs sm:text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                {a.body}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function AdminAnnouncementsPage() {
  return <AdminShell>{(admin) => <AnnouncementsAdminContent admin={admin} />}</AdminShell>;
}
