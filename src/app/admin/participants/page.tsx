"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  CheckCircle2,
  XCircle,
  KeyRound,
  Copy,
  Check,
  Ban,
  Trash2,
  UserPlus,
  FileSpreadsheet,
  Download,
  AlertTriangle,
} from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { VerificationBadge } from "@/components/ui/badges";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
  isSuspended: boolean;
  portalActivated: boolean;
  lastActiveAt: string;
  createdAt: string;
  _count: { tickets: number };
}

interface ImportRow {
  rowIndex: number;
  teamIdCode: string;
  email: string;
  teamName: string;
  status: "READY" | "CONFLICT_DB" | "CONFLICT_FILE" | "INVALID";
  conflictReason: string | null;
  existingMatch: {
    id: string;
    teamIdCode: string | null;
    email: string | null;
    teamName: string | null;
  } | null;
  action: "APPROVE" | "SKIP";
}

function ParticipantsContent({ admin }: { admin: AdminUserSession }) {
  const { toast } = useToast();
  const [participants, setParticipants] = useState<ParticipantRow[]>([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [activatedFilter, setActivatedFilter] = useState("");
  const [resetTarget, setResetTarget] = useState<ParticipantRow | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<ParticipantRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ParticipantRow | null>(null);
  const [tempPasswordInfo, setTempPasswordInfo] = useState<{
    teamLabel: string;
    temporaryPassword: string;
  } | null>(null);
  const [copiedTemp, setCopiedTemp] = useState(false);
  const tempDialogRef = useRef<HTMLDialogElement>(null);

  // Single Add Team modal state
  const [addOpen, setAddOpen] = useState(false);
  const addDialogRef = useRef<HTMLDialogElement>(null);
  const [addTeamId, setAddTeamId] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addTeamName, setAddTeamName] = useState("");
  const [addVerified, setAddVerified] = useState(true);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Import Excel modal state
  const [importOpen, setImportOpen] = useState(false);
  const importDialogRef = useRef<HTMLDialogElement>(null);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importParsing, setImportParsing] = useState(false);
  const [importCommitting, setImportCommitting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<{
    processed: number;
    total: number;
    created: number;
    updated: number;
    skipped: number;
  } | null>(null);

  const canVerify = admin.permissions.includes(PERMISSIONS.PARTICIPANTS_VERIFY);

  useEffect(() => {
    const dialog = tempDialogRef.current;
    if (!dialog) return;
    if (tempPasswordInfo && !dialog.open) dialog.showModal();
    else if (!tempPasswordInfo && dialog.open) dialog.close();
  }, [tempPasswordInfo]);

  useEffect(() => {
    const dialog = addDialogRef.current;
    if (!dialog) return;
    if (addOpen && !dialog.open) dialog.showModal();
    else if (!addOpen && dialog.open) dialog.close();
  }, [addOpen]);

  useEffect(() => {
    const dialog = importDialogRef.current;
    if (!dialog) return;
    if (importOpen && !dialog.open) dialog.showModal();
    else if (!importOpen && dialog.open) dialog.close();
  }, [importOpen]);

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

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    const target = resetTarget;
    setResetTarget(null);
    const res = await fetch(`/api/admin/participants/${target.id}/reset-password`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Reset failed", description: data.error, type: "error" });
      return;
    }
    setCopiedTemp(false);
    setTempPasswordInfo({
      teamLabel: target.teamIdCode || target.teamName || target.email || "Team",
      temporaryPassword: data.temporaryPassword,
    });
    toast({ title: "Temporary password generated", type: "success" });
    load();
  };

  const handleSuspendToggle = async () => {
    if (!suspendTarget) return;
    const target = suspendTarget;
    setSuspendTarget(null);
    const res = await fetch(`/api/admin/participants/${target.id}/suspend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isSuspended: !target.isSuspended }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Action failed", description: data.error, type: "error" });
      return;
    }
    toast({
      title: data.isSuspended ? "Team ID suspended" : "Team ID unsuspended",
      type: data.isSuspended ? "info" : "success",
    });
    load();
  };

  const handleDeleteTeam = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const res = await fetch(`/api/admin/participants/${target.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Delete failed", description: data.error, type: "error" });
      return;
    }
    toast({ title: "Team deleted", type: "info" });
    load();
  };

  const handleAddSingleTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddSubmitting(true);
    setAddError(null);
    try {
      const res = await fetch("/api/admin/participants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamIdCode: addTeamId,
          email: addEmail,
          teamName: addTeamName,
          verified: addVerified,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.error || "Failed to add team.");
        return;
      }
      setAddOpen(false);
      setAddTeamId("");
      setAddEmail("");
      setAddTeamName("");
      toast({ title: "Team added", type: "success" });
      load();
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportParsing(true);
    setImportError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/participants/import/preview", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || "Could not parse Excel/CSV file.");
        return;
      }
      setImportRows(
        (data.rows || []).map((r: Omit<ImportRow, "action"> & { defaultAction: "APPROVE" | "SKIP" }) => ({
          ...r,
          action: r.defaultAction,
        }))
      );
    } finally {
      setImportParsing(false);
      e.target.value = "";
    }
  };

  const handleCommitImport = async () => {
    const validRows = importRows.filter((r) => r.status !== "INVALID");
    if (validRows.length === 0) {
      setImportOpen(false);
      return;
    }

    const CHUNK_SIZE = 50;
    const startOffset = importProgress?.processed || 0;
    let processed = startOffset;
    let created = importProgress?.created || 0;
    let updated = importProgress?.updated || 0;
    let skipped = importProgress?.skipped || 0;

    setImportCommitting(true);
    setImportError(null);
    setImportProgress({
      processed,
      total: validRows.length,
      created,
      updated,
      skipped,
    });

    try {
      for (let i = startOffset; i < validRows.length; i += CHUNK_SIZE) {
        const chunk = validRows.slice(i, i + CHUNK_SIZE);
        const isFinalChunk = i + CHUNK_SIZE >= validRows.length;

        const res = await fetch("/api/admin/participants/import/commit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isFinalChunk,
            rows: chunk.map((r) => ({
              teamIdCode: r.teamIdCode,
              email: r.email,
              teamName: r.teamName,
              action: r.action,
              existingId: r.existingMatch?.id || null,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setImportError(
            `${data.error || "Chunk failed"} — Progress saved at ${processed}/${validRows.length}. Click Resume Import to continue remaining rows.`
          );
          return;
        }

        processed = Math.min(validRows.length, i + chunk.length);
        created += data.createdCount || 0;
        updated += data.updatedCount || 0;
        skipped += data.skippedCount || 0;

        setImportProgress({
          processed,
          total: validRows.length,
          created,
          updated,
          skipped,
        });
      }

      toast({
        title: "Import completed",
        description: `Created: ${created}, Updated: ${updated}, Skipped: ${skipped}`,
        type: "success",
      });
      setImportOpen(false);
      setImportRows([]);
      setImportProgress(null);
      load();
    } catch {
      setImportError(
        `Network error at ${processed}/${validRows.length}. Click Resume Import to continue only the remaining rows.`
      );
    } finally {
      setImportCommitting(false);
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

        {canVerify && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <UserPlus className="h-3.5 w-3.5 text-teal-600" />
              Add Team
            </button>
            <button
              type="button"
              onClick={() => {
                setImportError(null);
                setImportRows([]);
                setImportProgress(null);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Import New Team
            </button>
          </div>
        )}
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
              {canVerify && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {participants.map((p) => (
              <tr key={p.id} className="hover:bg-[var(--bg-muted)]/40">
                <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                  {p.teamName || "—"}
                </td>
                <td className="px-4 py-3 font-mono font-semibold">
                  <div className="flex items-center gap-2">
                    <span>{p.hasTeamId ? p.teamIdCode : "No Team ID Provided"}</span>
                    {p.isSuspended && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                        Suspended
                      </span>
                    )}
                  </div>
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
                    <div className="inline-flex items-center gap-2">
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
                      {p.hasTeamId && (
                        <button
                          type="button"
                          onClick={() => setResetTarget(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                        >
                          <KeyRound className="h-3 w-3" />
                          Reset Password
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSuspendTarget(p)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          p.isSuspended
                            ? "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
                            : "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                        }`}
                      >
                        <Ban className="h-3 w-3" />
                        {p.isSuspended ? "Unsuspend" : "Suspend"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        aria-label={`Delete ${p.teamIdCode || p.email || "team"}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(resetTarget)}
        title={`Reset password for ${resetTarget?.teamIdCode || resetTarget?.teamName || "team"}?`}
        description="This will generate a temporary password and sign out active sessions for this team. When they next log in, they will be required to set a new password and will receive a new Recovery Key."
        confirmLabel="Generate Temporary Password"
        onConfirm={handleResetPassword}
        onCancel={() => setResetTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={
          suspendTarget?.isSuspended
            ? `Unsuspend ${suspendTarget?.teamIdCode || suspendTarget?.teamName || "team"}?`
            : `Suspend ${suspendTarget?.teamIdCode || suspendTarget?.teamName || "team"}?`
        }
        description={
          suspendTarget?.isSuspended
            ? "This team will be allowed to sign in to the support portal again."
            : "This team will be immediately signed out and blocked from accessing the portal. Entering their Team ID will show a notice to contact the coordinators."
        }
        confirmLabel={suspendTarget?.isSuspended ? "Unsuspend Team" : "Suspend Team"}
        destructive={!suspendTarget?.isSuspended}
        onConfirm={handleSuspendToggle}
        onCancel={() => setSuspendTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.teamIdCode || deleteTarget?.teamName || "team"}?`}
        description={`This will permanently delete this team profile and all ${deleteTarget?._count.tickets || 0} of its associated tickets, messages, and sessions. This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        destructive
        onConfirm={handleDeleteTeam}
        onCancel={() => setDeleteTarget(null)}
      />

      <dialog
        ref={tempDialogRef}
        aria-labelledby="temp-pw-title"
        onCancel={(e) => {
          e.preventDefault();
          setTempPasswordInfo(null);
        }}
        className="m-auto max-w-md w-[calc(100%-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl"
      >
        <h1 id="temp-pw-title" className="text-lg font-bold">
          Temporary Password Generated
        </h1>
        <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
          Share this temporary password with <strong>{tempPasswordInfo?.teamLabel}</strong>. They
          will be asked to set a new password immediately after signing in and will receive a new
          Recovery Key.
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-3">
          <code className="font-mono text-base font-bold select-all">
            {tempPasswordInfo?.temporaryPassword}
          </code>
          <button
            type="button"
            onClick={async () => {
              if (!tempPasswordInfo) return;
              await navigator.clipboard.writeText(tempPasswordInfo.temporaryPassword);
              setCopiedTemp(true);
              toast({ title: "Temporary password copied", type: "success" });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold"
          >
            {copiedTemp ? <Check className="h-3.5 w-3.5 text-teal-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedTemp ? "Copied" : "Copy"}</span>
          </button>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => setTempPasswordInfo(null)}
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2 text-xs font-semibold text-white"
          >
            Done
          </button>
        </div>
      </dialog>

      {/* Single Add Team Modal */}
      <dialog
        ref={addDialogRef}
        aria-labelledby="add-team-title"
        onCancel={(e) => {
          e.preventDefault();
          setAddOpen(false);
        }}
        className="m-auto max-w-md w-[calc(100%-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl"
      >
        <h1 id="add-team-title" className="text-lg font-bold">
          Add Team (Single Entry)
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Pre-register a team so they appear in All Teams and can activate their password on first
          login.
        </p>

        <form onSubmit={handleAddSingleTeam} className="mt-4 space-y-3.5 text-xs">
          <div>
            <label className="block font-medium mb-1">Team ID *</label>
            <input
              type="text"
              required
              placeholder="HH-VITB-JHU-2027-00340"
              value={addTeamId}
              onChange={(e) => setAddTeamId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Email ID *</label>
            <input
              type="email"
              required
              placeholder="teamlead@example.edu"
              value={addEmail}
              onChange={(e) => setAddEmail(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Team Name *</label>
            <input
              type="text"
              required
              placeholder="MedPulse AI"
              value={addTeamName}
              onChange={(e) => setAddTeamName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5"
            />
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={addVerified}
              onChange={(e) => setAddVerified(e.target.checked)}
            />
            <span>Mark as Manually Verified</span>
          </label>

          {addError && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {addError}
            </p>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addSubmitting}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-4 py-2 font-semibold text-white"
            >
              {addSubmitting ? "Adding..." : "Add Team"}
            </button>
          </div>
        </form>
      </dialog>

      {/* Import New Team (Excel / CSV + Review) Modal */}
      <dialog
        ref={importDialogRef}
        aria-labelledby="import-teams-title"
        onCancel={(e) => {
          e.preventDefault();
          setImportOpen(false);
        }}
        className="m-auto max-w-4xl w-[calc(100%-2rem)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 id="import-teams-title" className="text-lg font-bold">
              Import Teams from Excel / CSV
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Upload a sheet with 3 columns: <strong>Team ID</strong>, <strong>Email ID</strong>,
              and <strong>Team Name</strong>. Duplicates are flagged for review before saving.
            </p>
          </div>
          <a
            href="/api/admin/participants/import/preview"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-muted)]"
          >
            <Download className="h-3.5 w-3.5" />
            Download Template (.xlsx)
          </a>
        </div>

        <div className="mt-4">
          <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-teal-400 bg-teal-50/40 dark:bg-teal-950/30 px-4 py-3 text-xs font-semibold cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-950/50">
            <FileSpreadsheet className="h-4 w-4 text-teal-600" />
            <span>{importParsing ? "Parsing file..." : "Choose Excel (.xlsx) or CSV File"}</span>
            <input
              type="file"
              accept=".xlsx,.csv"
              onChange={handleImportFile}
              className="sr-only"
            />
          </label>
        </div>

        {importError && (
          <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            {importError}
          </p>
        )}

        {importRows.length > 0 && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap gap-3">
                <span>
                  Total: <strong>{importRows.length}</strong>
                </span>
                <span className="text-teal-700 dark:text-teal-300">
                  Approved:{" "}
                  <strong>
                    {importRows.filter((r) => r.status !== "INVALID" && r.action === "APPROVE").length}
                  </strong>
                </span>
                <span className="text-amber-700 dark:text-amber-300">
                  Conflicts:{" "}
                  <strong>
                    {importRows.filter((r) => r.status === "CONFLICT_DB" || r.status === "CONFLICT_FILE").length}
                  </strong>
                </span>
                <span className="text-rose-700 dark:text-rose-300">
                  Invalid:{" "}
                  <strong>{importRows.filter((r) => r.status === "INVALID").length}</strong>
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setImportRows((prev) =>
                      prev.map((r) =>
                        r.status === "CONFLICT_DB" || r.status === "CONFLICT_FILE"
                          ? { ...r, action: "SKIP" }
                          : r
                      )
                    )
                  }
                  className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium"
                >
                  Skip All Conflicts
                </button>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[var(--bg-muted)] text-[11px] uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Team ID</th>
                    <th className="px-3 py-2">Email ID</th>
                    <th className="px-3 py-2">Team Name</th>
                    <th className="px-3 py-2">Review Status</th>
                    <th className="px-3 py-2 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {importRows.map((row, idx) => (
                    <tr
                      key={row.rowIndex}
                      className={
                        row.status === "INVALID"
                          ? "bg-rose-50/50 dark:bg-rose-950/20"
                          : row.status !== "READY"
                            ? "bg-amber-50/50 dark:bg-amber-950/20"
                            : ""
                      }
                    >
                      <td className="px-3 py-2 text-[var(--text-secondary)]">{row.rowIndex}</td>
                      <td className="px-3 py-2 font-mono">{row.teamIdCode}</td>
                      <td className="px-3 py-2">{row.email}</td>
                      <td className="px-3 py-2">{row.teamName}</td>
                      <td className="px-3 py-2">
                        {row.status === "READY" ? (
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 font-medium">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{row.conflictReason}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {row.status === "INVALID" ? (
                          <span className="text-[11px] text-rose-600 font-semibold">Skipped</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setImportRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, action: r.action === "APPROVE" ? "SKIP" : "APPROVE" }
                                    : r
                                )
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                              row.action === "APPROVE"
                                ? "bg-teal-600 text-white"
                                : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {row.action === "APPROVE" ? (
                              <>
                                <Check className="h-3 w-3" /> Approve
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3 w-3" /> Skip
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {importProgress && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-2 dark:border-teal-800 dark:bg-teal-950/30">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>
                Importing teams: {importProgress.processed} / {importProgress.total} (
                {Math.round((importProgress.processed / Math.max(1, importProgress.total)) * 100)}%)
              </span>
              <span className="text-[var(--text-secondary)]">
                Created: {importProgress.created} · Updated: {importProgress.updated} · Skipped:{" "}
                {importProgress.skipped}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
              <div
                className="h-full bg-teal-600 transition-all duration-300"
                style={{
                  width: `${Math.round((importProgress.processed / Math.max(1, importProgress.total)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={importCommitting}
            onClick={() => setImportOpen(false)}
            className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium disabled:opacity-50"
          >
            Cancel
          </button>
          {importRows.length > 0 && (
            <button
              type="button"
              disabled={importCommitting}
              onClick={handleCommitImport}
              className="rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-5 py-2 text-xs font-semibold text-white"
            >
              {importCommitting
                ? `Importing (${importProgress?.processed || 0}/${importProgress?.total || 0})...`
                : importProgress && importProgress.processed > 0 && importProgress.processed < importProgress.total
                  ? "Resume Import (Remaining Rows)"
                  : "Confirm & Import Approved Teams"}
            </button>
          )}
        </div>
      </dialog>
    </div>
  );
}

export default function AdminParticipantsPage() {
  return <AdminShell>{(admin) => <ParticipantsContent admin={admin} />}</AdminShell>;
}
