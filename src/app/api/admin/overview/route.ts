import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { getAppSettings } from "@/lib/settings";
import { STATUS_LABELS, PRIORITY_LABELS } from "@/lib/constants";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const settings = await getAppSettings();
  const now = new Date();
  const threeHoursAgo = new Date(now.getTime() - settings.responseWindowHours * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const startOfTodayIst = new Date(
    new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })).setHours(0, 0, 0, 0)
  );

  const [
    totalTickets,
    unassignedTickets,
    resolvedToday,
    pendingOver3Hours,
    statusGroups,
    priorityGroups,
    categoryGroups,
    workloadGroups,
    recentCreated,
    respondedTickets,
    resolvedTickets,
    categories,
    admins,
    recentActivity,
    overdueTickets,
  ] = await Promise.all([
    prisma.ticket.count(),
    prisma.ticket.count({
      where: { assignedAdminId: null, status: { notIn: ["RESOLVED", "CLOSED"] } },
    }),
    prisma.ticket.count({ where: { resolvedAt: { gte: startOfTodayIst } } }),
    prisma.ticket.count({
      where: {
        firstRespondedAt: null,
        status: { notIn: ["RESOLVED", "CLOSED"] },
        createdAt: { lt: threeHoursAgo },
      },
    }),
    prisma.ticket.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.ticket.groupBy({ by: ["priority"], _count: { _all: true } }),
    prisma.ticket.groupBy({ by: ["categoryId"], _count: { _all: true } }),
    prisma.ticket.groupBy({
      by: ["assignedAdminId"],
      where: { assignedAdminId: { not: null }, status: { notIn: ["RESOLVED", "CLOSED"] } },
      _count: { _all: true },
    }),
    prisma.ticket.findMany({
      where: { createdAt: { gte: fourteenDaysAgo } },
      select: { createdAt: true },
    }),
    prisma.ticket.findMany({
      where: { firstRespondedAt: { not: null } },
      select: { createdAt: true, firstRespondedAt: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.ticket.findMany({
      where: { resolvedAt: { not: null } },
      select: { createdAt: true, resolvedAt: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.ticketCategory.findMany({ select: { id: true, name: true } }),
    prisma.adminUser.findMany({ where: { isActive: true }, select: { id: true, fullName: true } }),
    prisma.ticketActivityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      include: {
        ticket: { select: { id: true, ticketNumber: true, subject: true, status: true } },
      },
    }),
    prisma.ticket.findMany({
      where: {
        firstRespondedAt: null,
        status: { notIn: ["RESOLVED", "CLOSED"] },
        createdAt: { lt: threeHoursAgo },
      },
      orderBy: { createdAt: "asc" },
      take: 6,
      select: {
        id: true,
        ticketNumber: true,
        subject: true,
        status: true,
        createdAt: true,
      },
    }),
  ]);

  const statusCountMap = new Map(statusGroups.map((s) => [s.status, s._count._all]));
  const catNameMap = new Map(categories.map((c) => [c.id, c.name]));
  const workloadMap = new Map(
    workloadGroups.map((w) => [w.assignedAdminId as string, w._count._all])
  );

  const volumeByDateMap = new Map<string, number>();
  for (const row of recentCreated) {
    const dayKey = row.createdAt.toISOString().slice(0, 10);
    volumeByDateMap.set(dayKey, (volumeByDateMap.get(dayKey) || 0) + 1);
  }

  let firstRespSum = 0;
  for (const r of respondedTickets) {
    if (r.firstRespondedAt) {
      firstRespSum += r.firstRespondedAt.getTime() - r.createdAt.getTime();
    }
  }
  let resSum = 0;
  for (const r of resolvedTickets) {
    if (r.resolvedAt) {
      resSum += r.resolvedAt.getTime() - r.createdAt.getTime();
    }
  }

  return NextResponse.json({
    kpis: {
      totalTickets,
      openTickets: statusCountMap.get("OPEN") || 0,
      unassignedTickets,
      inProgressTickets:
        (statusCountMap.get("IN_PROGRESS") || 0) + (statusCountMap.get("REOPENED") || 0),
      awaitingResponseTickets: statusCountMap.get("AWAITING_PARTICIPANT_RESPONSE") || 0,
      resolvedToday,
      closedTickets: statusCountMap.get("CLOSED") || 0,
      pendingOver3Hours,
      avgFirstResponseMinutes:
        respondedTickets.length > 0
          ? Math.round(firstRespSum / respondedTickets.length / 60000)
          : 0,
      avgResolutionMinutes:
        resolvedTickets.length > 0 ? Math.round(resSum / resolvedTickets.length / 60000) : 0,
    },
    charts: {
      volumeOverTime: Array.from(volumeByDateMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
      byCategory: categoryGroups.map((c) => ({
        name: catNameMap.get(c.categoryId) || "Other",
        count: c._count._all,
      })),
      byStatus: statusGroups.map((s) => ({
        status: s.status,
        name: STATUS_LABELS[s.status] || s.status,
        count: s._count._all,
      })),
      byPriority: priorityGroups.map((p) => ({
        priority: p.priority,
        name: PRIORITY_LABELS[p.priority] || p.priority,
        count: p._count._all,
      })),
      agentWorkload: admins.map((a) => ({
        name: a.fullName,
        activeTickets: workloadMap.get(a.id) || 0,
      })),
    },
    recentActivity,
    overdueTickets,
  });
}
