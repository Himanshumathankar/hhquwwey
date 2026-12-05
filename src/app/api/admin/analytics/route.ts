import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { getAppSettings } from "@/lib/settings";

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.ANALYTICS_VIEW);
  if (guard.errorResponse) return guard.errorResponse;

  const { searchParams } = new URL(request.url);
  const dateFrom = searchParams.get("dateFrom")?.trim();
  const dateTo = searchParams.get("dateTo")?.trim();

  const where: Record<string, unknown> = {};
  if (dateFrom || dateTo) {
    const createdAt: Record<string, Date> = {};
    if (dateFrom) {
      const d = new Date(`${dateFrom}T00:00:00+05:30`);
      if (!Number.isNaN(d.getTime())) createdAt.gte = d;
    }
    if (dateTo) {
      const d = new Date(`${dateTo}T23:59:59.999+05:30`);
      if (!Number.isNaN(d.getTime())) createdAt.lte = d;
    }
    if (Object.keys(createdAt).length > 0) where.createdAt = createdAt;
  }

  const settings = await getAppSettings();
  const targetMs = settings.responseWindowHours * 60 * 60 * 1000;

  const [tickets, categories, departments, admins, participants] = await Promise.all([
    prisma.ticket.findMany({
      where: where as never,
      include: {
        participant: { select: { hasTeamId: true, verificationStatus: true } },
      },
    }),
    prisma.ticketCategory.findMany({ select: { id: true, name: true } }),
    prisma.department.findMany({ select: { id: true, name: true } }),
    prisma.adminUser.findMany({ select: { id: true, fullName: true } }),
    prisma.participant.groupBy({
      by: ["verificationStatus"],
      _count: { _all: true },
    }),
  ]);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  const byDay = new Map<string, number>();
  const byCategory = new Map<string, number>();
  const byDepartment = new Map<string, number>();
  const agentStats = new Map<string, { assigned: number; resolved: number }>();

  let openCount = 0;
  let resolvedCount = 0;
  let reopenedCount = 0;
  let withoutTeamIdCount = 0;
  let firstRespSum = 0;
  let firstRespCount = 0;
  let within3hCount = 0;
  let resSum = 0;
  let resCount = 0;

  for (const t of tickets) {
    const day = t.createdAt.toISOString().slice(0, 10);
    byDay.set(day, (byDay.get(day) || 0) + 1);

    const cName = catMap.get(t.categoryId) || "Other";
    byCategory.set(cName, (byCategory.get(cName) || 0) + 1);

    const dName = t.departmentId ? deptMap.get(t.departmentId) || "Unrouted" : "Unrouted";
    byDepartment.set(dName, (byDepartment.get(dName) || 0) + 1);

    if (t.status === "RESOLVED" || t.status === "CLOSED") resolvedCount++;
    else openCount++;

    if (t.reopenedAt || t.status === "REOPENED") reopenedCount++;
    if (!t.participant.hasTeamId) withoutTeamIdCount++;

    if (t.firstRespondedAt) {
      const diff = t.firstRespondedAt.getTime() - t.createdAt.getTime();
      firstRespSum += diff;
      firstRespCount++;
      if (diff <= targetMs) within3hCount++;
    }
    if (t.resolvedAt) {
      resSum += t.resolvedAt.getTime() - t.createdAt.getTime();
      resCount++;
    }

    if (t.assignedAdminId) {
      const cur = agentStats.get(t.assignedAdminId) || { assigned: 0, resolved: 0 };
      cur.assigned++;
      if (t.status === "RESOLVED" || t.status === "CLOSED") cur.resolved++;
      agentStats.set(t.assignedAdminId, cur);
    }
  }

  return NextResponse.json({
    summary: {
      totalTickets: tickets.length,
      openTickets: openCount,
      resolvedTickets: resolvedCount,
      withoutTeamIdTickets: withoutTeamIdCount,
      reopeningRatePercent:
        tickets.length > 0 ? Math.round((reopenedCount / tickets.length) * 1000) / 10 : 0,
      avgFirstResponseMinutes:
        firstRespCount > 0 ? Math.round(firstRespSum / firstRespCount / 60000) : 0,
      avgResolutionMinutes: resCount > 0 ? Math.round(resSum / resCount / 60000) : 0,
      withinTargetPercent:
        firstRespCount > 0 ? Math.round((within3hCount / firstRespCount) * 1000) / 10 : 0,
    },
    byDay: Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count })),
    byCategory: Array.from(byCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count })),
    byDepartment: Array.from(byDepartment.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count })),
    agentPerformance: admins.map((a) => ({
      id: a.id,
      name: a.fullName,
      assigned: agentStats.get(a.id)?.assigned || 0,
      resolved: agentStats.get(a.id)?.resolved || 0,
    })),
    verificationStats: participants.map((p) => ({
      status: p.verificationStatus,
      count: p._count._all,
    })),
  });
}
