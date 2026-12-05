"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, CheckCircle2, XCircle } from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { VerificationBadge } from "@/components/ui/badges";
import { useToast } from "@/components/ui/toast";
import { PERMISSIONS } from "@/lib/constants";
import { formatIST } from "@/lib/time";
import { VerificationStatus } from "@prisma/client";

interface ParticipantRow {
  id: string;
  hasTeamId: boolean;
  teamIdCode: string | null;
  email: string | null;
  teamName: string | null;
  fullName: string | null;
  verificationStatus: VerificationStatus;
  portalActivated: boolean;
  lastActiveAt: string;
  createdAt: string;
  _count: { tickets: number };
}

function ParticipantsContent({ admin }: { admin: AdminUserSession }) {
  const { toast } = useToast();
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [activatedFilter, setActivatedFilter] = useState("");
  const canVerify = admin.permissions.includes(PERMISSIONS.PARTICIPANTS_VERIFY);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (statusFilter) params.set("verificationStatus", statusFilter);
    if (activatedFilter) params.set("activated", activatedFilter);
    const res = await fetch(`/api/admin/participants?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setParticipants(d.participants || []);
    }
  }, [q, statusFilter, activatedFilter]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const updateVerification = async (id: string, verificationStatus: VerificationStatus) => {
    const res = await fetch(`/api/admin/participants/${id}/verify`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verificationStatus }),
    });
    if (res.ok) {
      toast({ title: "Verification status updated", type: "success" });
      load();
    } else {
      const d = await res.json();
      toast({ title: "Update failed", description: d.error, type: "error" });
    }
  };

  const activatedCount = participants.filter((p) => p.portalActivated).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            All Teams &amp; Support Portal Status ({participants.length})
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            View team names, Team IDs, emails, whether they have activated their support portal,
            and verification status. ({activatedCount} activated)
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            placeholder="Search Team ID, email, team name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={activatedFilter}
          onChange={(e) => setActivatedFilter(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
        >
          <option value="">All Portal States</option>
          <option value="true">Portal Activated</option>
          <option value="false">Not Activated</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
        >
          <option value="">All Verification Statuses</option>
          <option value="UNVERIFIED">Unverified</option>
          <option value="MANUALLY_VERIFIED">Manually Verified</option>
          <option value="INVALID">Invalid</option>
        </select>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3">Team Name</th>
              <th className="px-4 py-3">Team ID</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Portal Activated</th>
              <th className="px-4 py-3">Tickets</th>
              <th className="px-4 py-3">Verification</th>
              <th className="px-4 py-3">Last Active (IST)</th>
              {canVerify && <th className="px-4 py-3 text-right">Verify</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {participants.map((p) => (
              <tr key={p.id} className="hover:bg-[var(--bg-muted)]/40">
                <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                  {p.teamName || "—"}
                </td>
                <td className="px-4 py-3 font-mono font-semibold">
                  {p.hasTeamId ? p.teamIdCode : "No Team ID Provided"}
                </td>
                <td className="px-4 py-3">{p.email || "—"}</td>
                <td className="px-4 py-3">
                  {p.portalActivated ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <XCircle className="h-3 w-3" />
                      Not Activated
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{p._count.tickets}</td>
                <td className="px-4 py-3">
                  <VerificationBadge status={p.verificationStatus} />
                </td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">
                  {formatIST(p.lastActiveAt)}
                </td>
                {canVerify && (
                  <td className="px-4 py-3 text-right">
                    <select
                      aria-label={`Verify ${p.teamIdCode || p.email}`}
                      value={p.verificationStatus}
                      onChange={(e) =>
                        updateVerification(p.id, e.target.value as VerificationStatus)
                      }
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs"
                    >
                      <option value="UNVERIFIED">Unverified</option>
                      <option value="MANUALLY_VERIFIED">Manually Verified</option>
                      <option value="INVALID">Invalid</option>
                    </select>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminParticipantsPage() {
  return <AdminShell>{(admin) => <ParticipantsContent admin={admin} />}</AdminShell>;
}
