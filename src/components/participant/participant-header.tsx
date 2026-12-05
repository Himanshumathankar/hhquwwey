"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Megaphone } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useToast } from "@/components/ui/toast";

export interface ParticipantInfo {
  id: string;
  hasTeamId: boolean;
  teamIdCode: string | null;
  email: string | null;
  teamName: string | null;
  fullName: string | null;
  recoveryKeyPrefix: string;
}

export function ParticipantHeader({
  participant,
  unreadAnnouncementsCount = 0,
  onOpenAnnouncements,
}: {
  participant: ParticipantInfo;
  unreadAnnouncementsCount?: number;
  onOpenAnnouncements?: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const handleLogout = async () => {
    await fetch("/api/participant/logout", { method: "POST" });
    toast({ title: "Signed out", type: "info" });
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4 min-w-0">
          <Link href="/dashboard" className="shrink-0">
            <BrandLogo />
          </Link>
          <div className="hidden md:flex items-center gap-2 border-l border-[var(--border-subtle)] pl-4 text-xs">
            <span className="font-mono font-semibold text-[var(--text-primary)] bg-[var(--bg-muted)] px-2.5 py-1 rounded-md">
              {participant.teamIdCode || participant.email}
            </span>
            {participant.teamName && (
              <span className="text-[var(--text-secondary)] truncate max-w-[180px]">
                {participant.teamName}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {onOpenAnnouncements ? (
            <button
              type="button"
              onClick={onOpenAnnouncements}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <Megaphone className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span className="hidden sm:inline">Announcements</span>
              {unreadAnnouncementsCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadAnnouncementsCount}
                </span>
              )}
            </button>
          ) : (
            <Link
              href="/dashboard#announcements"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <Megaphone className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span className="hidden sm:inline">Announcements</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
          <ThemeToggle />
        </div>
      </div>

      {/* Mobile identity strip */}
      <div className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-1.5 text-xs flex items-center justify-between">
        <span className="font-mono font-semibold text-[var(--text-primary)] truncate">
          {participant.teamIdCode || participant.email}
        </span>
        {participant.teamName && (
          <span className="text-[var(--text-secondary)] truncate ml-2">{participant.teamName}</span>
        )}
      </div>
    </header>
  );
}
