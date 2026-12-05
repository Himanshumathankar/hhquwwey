"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { AlertTriangle, Clock, ArrowRight } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import { StatusBadge } from "@/components/ui/badges";
import { formatIST } from "@/lib/time";
import { TicketStatus } from "@prisma/client";

interface OverviewData {
  kpis: {
    totalTickets: number;
    openTickets: number;
    unassignedTickets: number;
    inProgressTickets: number;
    awaitingResponseTickets: number;
    resolvedToday: number;
    closedTickets: number;
    pendingOver3Hours: number;
    avgFirstResponseMinutes: number;
    avgResolutionMinutes: number;
  };
  charts: {
    volumeOverTime: Array<{ date: string; count: number }>;
    byCategory: Array<{ name: string; count: number }>;
    byStatus: Array<{ status: string; name: string; count: number }>;
    byPriority: Array<{ priority: string; name: string; count: number }>;
    agentWorkload: Array<{ name: string; activeTickets: number }>;
  };
  recentActivity: Array<{
    id: string;
    actorName: string;
    action: string;
    createdAt: string;
    ticket: { id: string; ticketNumber: string; subject: string; status: TicketStatus };
  }>;
  overdueTickets: Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    status: TicketStatus;
    createdAt: string;
  }>;
}

const CHART_COLORS = ["#0d9488", "#0284c7", "#6366f1", "#f59e0b", "#64748b", "#e11d48"];

function AdminDashboardContent() {
  const [data, setData] = useState<OverviewData | null>(null);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData);
  }, []);

  if (!data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-[var(--bg-muted)]" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl bg-[var(--bg-muted)]" />
          <div className="h-72 rounded-2xl bg-[var(--bg-muted)]" />
        </div>
      </div>
    );
  }

  const kpiCards = [
    { label: "Total Tickets", value: data.kpis.totalTickets },
    { label: "Open Tickets", value: data.kpis.openTickets },
    { label: "Unassigned Tickets", value: data.kpis.unassignedTickets },
    { label: "In Progress", value: data.kpis.inProgressTickets },
    { label: "Awaiting Participant", value: data.kpis.awaitingResponseTickets },
    { label: "Resolved Today", value: data.kpis.resolvedToday },
    { label: "Closed Tickets", value: data.kpis.closedTickets },
    {
      label: "Pending > 3 Hours",
      value: data.kpis.pendingOver3Hours,
      alert: data.kpis.pendingOver3Hours > 0,
    },
    { label: "Avg First Response", value: `${data.kpis.avgFirstResponseMinutes}m` },
    { label: "Avg Resolution Time", value: `${data.kpis.avgResolutionMinutes}m` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Support Operations Overview
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Real-time queue health, response targets, and committee workload (IST)
          </p>
        </div>
        <Link
          href="/admin/tickets"
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
        >
          <span>Open Ticket Workspace</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* 10 KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {kpiCards.map((k) => (
          <div
            key={k.label}
            className={`rounded-xl border p-4 shadow-xs ${
              k.alert
                ? "border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            }`}
          >
            <p className="text-xs font-medium text-[var(--text-secondary)]">{k.label}</p>
            <p
              className={`mt-1.5 text-2xl font-bold ${
                k.alert ? "text-rose-700 dark:text-rose-300" : "text-[var(--text-primary)]"
              }`}
            >
              {k.value}
            </p>
          </div>
        ))}
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)] mb-4">
            Ticket Volume Over Time
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.volumeOverTime}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#0d9488" fill="#0d9488" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)] mb-4">
            Tickets by Status
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.byStatus}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ name, value }) => `${name} (${value})`}
                >
                  {data.charts.byStatus.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)] mb-4">
            Tickets by Category
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.byCategory.slice(0, 8)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0284c7" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)] mb-4">
            Support Agent Active Workload
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.agentWorkload}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="activeTickets" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Overdue & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              Tickets Pending Over 3 Hours
            </h2>
            <Link
              href="/admin/tickets?overdue3h=true"
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              View all
            </Link>
          </div>

          {data.overdueTickets.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              All active tickets have received a first response within the 3-hour target.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {data.overdueTickets.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/tickets/${t.id}`}
                      className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      {t.ticketNumber}
                    </Link>
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {t.subject}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Created {formatIST(t.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)] mb-4">
            Recent Activity
          </h2>
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.recentActivity.slice(0, 8).map((act) => (
              <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="text-[var(--text-primary)] truncate">
                    <strong>{act.actorName}</strong> · {act.action.replace(/_/g, " ").toLowerCase()}
                  </p>
                  <Link
                    href={`/admin/tickets/${act.ticket.id}`}
                    className="text-[11px] font-mono text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    {act.ticket.ticketNumber} — {act.ticket.subject}
                  </Link>
                </div>
                <span className="text-[11px] text-[var(--text-secondary)] shrink-0 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatIST(act.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function AdminDashboardPage() {
  return <AdminShell>{() => <AdminDashboardContent />}</AdminShell>;
}
