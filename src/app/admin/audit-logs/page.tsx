"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import { formatIST } from "@/lib/time";

interface AuditLogRow {
  id: string;
  adminName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValue: string | null;
  newValue: string | null;
  ipAddress: string | null;
  createdAt: string;
}

function AuditLogsContent() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const res = await fetch(`/api/admin/audit-logs?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setLogs(d.logs || []);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">System Audit Logs</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Append-only administrative activity trail (IST timestamps)
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            placeholder="Filter by admin name, action, entity..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-[11px] uppercase text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3">Timestamp (IST)</th>
              <th className="px-4 py-3">Administrator</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 whitespace-nowrap text-[var(--text-secondary)]">
                  {formatIST(l.createdAt)}
                </td>
                <td className="px-4 py-3 font-semibold">{l.adminName}</td>
                <td className="px-4 py-3 font-mono text-[11px]">{l.action}</td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">
                  {l.entityType} {l.entityId ? `(${l.entityId.slice(0, 8)})` : ""}
                </td>
                <td className="px-4 py-3">
                  {l.oldValue || l.newValue
                    ? `${l.oldValue || "—"} → ${l.newValue || "—"}`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminAuditLogsPage() {
  return <AdminShell>{() => <AuditLogsContent />}</AdminShell>;
}
