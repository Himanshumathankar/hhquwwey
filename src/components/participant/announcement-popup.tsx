"use client";

import React, { useEffect, useRef } from "react";
import { Megaphone, CheckCircle2, Pin } from "lucide-react";
import { formatIST } from "@/lib/time";

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  isRead: boolean;
  createdAt: string;
}

export function AnnouncementPopup({
  open,
  announcements,
  onMarkRead,
  onClose,
}: {
  open: boolean;
  announcements: AnnouncementItem[];
  onMarkRead: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (announcements.length === 0) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby="announcement-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto max-w-lg w-[calc(100%-2rem)] rounded-2xl border border-teal-300 bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl dark:border-teal-800"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300 shrink-0">
          <Megaphone className="h-6 w-6" />
        </div>
        <div>
          <h1 id="announcement-dialog-title" className="text-lg font-bold">
            Organising Committee Announcement
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {announcements.length} unread announcement{announcements.length > 1 ? "s" : ""} for your
            team
          </p>
        </div>
      </div>

      <div className="mt-4 max-h-80 overflow-y-auto space-y-3 pr-1">
        {announcements.map((a) => (
          <article
            key={a.id}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-4 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                {a.isPinned && <Pin className="h-3.5 w-3.5 text-teal-600 shrink-0" />}
                <span>{a.title}</span>
              </h2>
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

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          autoFocus
          onClick={onMarkRead}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Mark as Read &amp; Continue to Dashboard</span>
        </button>
      </div>
    </dialog>
  );
}
