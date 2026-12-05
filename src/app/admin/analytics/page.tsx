"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Download } from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { PERMISSIONS } from "@/lib/constants";

interface AnalyticsData {
  summary: {
    totalTickets: number;
    openTickets: number;
    resolvedTickets: number;
    withoutTeamIdTickets: number;
    reopeningRatePercent: number;
    avgFirstResponseMinutes: number;
    avgResolutionMinutes: number;
    withinTargetPercent: number;
  };
  byDay: Array<{ date: string; count: number }>;
  byCategory: Array<{ name: string; count: number }>;
  byDepartment: Array<{ name: string; count: number }>;
  agentPerformance: Array<{ id: string; name: string; assigned: number; resolved: number }>;
  verificationStats: Array<{ status: string; count: number }>;
}

function AnalyticsContent({ admin }: { admin: AdminUserSession }) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const canExport = admin.permissions.includes(PERMISSIONS.DATA_EXPORT);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    const res = await fetch(`/api/admin/analytics?${params.toString()}`);
    if (res.ok) setData(await res.json());
  }, [dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return <div className="h-96 rounded-2xl bg-[var(--bg-muted)] animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Analytics &amp; Reporting
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Response times, resolution rates, department load, and participant verification metrics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
          />
          <input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
          />
          {canExport && (
            <>
              <a
                href="/api/admin/export?format=csv"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </a>
              <a
                href="/api/admin/export?format=xlsx"
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 px-3 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Excel (.xlsx)
              </a>
            </>
          )}
        </div>
      </div>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-secondary)]">Responded Within 3h</p>
          <p className="mt-1 text-2xl font-bold text-teal-600 dark:text-teal-400">
            {data.summary.withinTargetPercent}%
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-secondary)]">Avg First Response</p>
          <p className="mt-1 text-2xl font-bold">{data.summary.avgFirstResponseMinutes}m</p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-secondary)]">Without Team ID</p>
          <p className="mt-1 text-2xl font-bold">{data.summary.withoutTeamIdTickets}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-secondary)]">Reopening Rate</p>
          <p className="mt-1 text-2xl font-bold">{data.summary.reopeningRatePercent}%</p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold mb-4">Tickets by Department</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byDepartment} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0d9488" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold mb-4">Agent Resolution Performance</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.agentPerformance}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="assigned" fill="#0284c7" name="Assigned" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" fill="#0d9488" name="Resolved" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  return <AdminShell>{(admin) => <AnalyticsContent admin={admin} />}</AdminShell>;
}
