import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/admin";
import { PERMISSIONS } from "@/lib/constants";
import { getAppSettings } from "@/lib/settings";
import { computeSlaMetrics } from "@/lib/time";
import {
  TeamLeaderStatus,
  TicketPriority,
  TicketStatus,
  VerificationStatus,
} from "@prisma/client";

export async function GET(request: NextRequest) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const canViewAll = hasPermission(admin, PERMISSIONS.TICKETS_VIEW_ALL);
  const canViewAssigned = hasPermission(admin, PERMISSIONS.TICKETS_VIEW_ASSIGNED);
  if (!canViewAll && !canViewAssigned) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const categoryId = searchParams.get("categoryId")?.trim() || "";
  const status = searchParams.get("status")?.trim() || "";
  const priority = searchParams.get("priority")?.trim() || "";
  const assignedAdminId = searchParams.get("assignedAdminId")?.trim() || "";
  const departmentId = searchParams.get("departmentId")?.trim() || "";
  const unassigned = searchParams.get("unassigned") === "true";
  const myAssigned = searchParams.get("myAssigned") === "true";
  const verificationStatus = searchParams.get("verificationStatus")?.trim() || "";
  const hasTeamId = searchParams.get("hasTeamId")?.trim() || "";
  const teamLeaderStatus = searchParams.get("teamLeaderStatus")?.trim() || "";
  const overdue3h = searchParams.get("overdue3h") === "true";
  const recentlyUpdated = searchParams.get("recentlyUpdated") === "true";
  const dateFrom = searchParams.get("dateFrom")?.trim() || "";
  const dateTo = searchParams.get("dateTo")?.trim() || "";
  const sortBy = searchParams.get("sortBy")?.trim() || "updatedAt";
  const sortOrder = searchParams.get("sortOrder") === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(searchParams.get("page") || "1"));
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || "25")));

  const settings = await getAppSettings();
  const andConditions: Array<Record<string, unknown>> = [];

  if (!canViewAll) {
    andConditions.push({
      OR: [
        { assignedAdminId: admin.id },
        { assignedAdminId: null },
        ...(admin.departmentIds.length > 0
          ? [{ departmentId: { in: admin.departmentIds } }]
          : []),
      ],
    });
  }

  if (q) {
    andConditions.push({
      OR: [
        { ticketNumber: { contains: q, mode: "insensitive" } },
        { subject: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { submittedTeamName: { contains: q, mode: "insensitive" } },
        { submittedByName: { contains: q, mode: "insensitive" } },
        { participant: { teamIdCode: { contains: q, mode: "insensitive" } } },
        { participant: { email: { contains: q, mode: "insensitive" } } },
      ],
    });
  }

  if (categoryId) andConditions.push({ categoryId });
  if (status && Object.values(TicketStatus).includes(status as TicketStatus)) {
    andConditions.push({ status });
  }
  if (priority && Object.values(TicketPriority).includes(priority as TicketPriority)) {
    andConditions.push({ priority });
  }
  if (departmentId) andConditions.push({ departmentId });
  if (unassigned) {
    andConditions.push({ assignedAdminId: null });
  } else if (myAssigned) {
    andConditions.push({ assignedAdminId: admin.id });
  } else if (assignedAdminId) {
    andConditions.push({ assignedAdminId });
  }

  if (
    verificationStatus &&
    Object.values(VerificationStatus).includes(verificationStatus as VerificationStatus)
  ) {
    andConditions.push({ participant: { verificationStatus } });
  }

  if (hasTeamId === "true") {
    andConditions.push({ participant: { hasTeamId: true } });
  } else if (hasTeamId === "false") {
    andConditions.push({ participant: { hasTeamId: false } });
  }

  if (
    teamLeaderStatus &&
    Object.values(TeamLeaderStatus).includes(teamLeaderStatus as TeamLeaderStatus)
  ) {
    andConditions.push({ teamLeaderStatus });
  }

  if (dateFrom) {
    const d = new Date(`${dateFrom}T00:00:00+05:30`);
    if (!Number.isNaN(d.getTime())) andConditions.push({ createdAt: { gte: d } });
  }
  if (dateTo) {
    const d = new Date(`${dateTo}T23:59:59.999+05:30`);
    if (!Number.isNaN(d.getTime())) andConditions.push({ createdAt: { lte: d } });
  }

  if (overdue3h) {
    const cutoff = new Date(Date.now() - settings.responseWindowHours * 60 * 60 * 1000);
    andConditions.push({
      firstRespondedAt: null,
      status: { notIn: ["RESOLVED", "CLOSED"] },
      createdAt: { lt: cutoff },
    });
  }

  if (recentlyUpdated) {
    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
    andConditions.push({ updatedAt: { gte: sixHoursAgo } });
  }

  const where = andConditions.length > 0 ? { AND: andConditions } : {};

  const allowedSortFields = new Set(["createdAt", "updatedAt", "priority", "status", "ticketNumber"]);
  const orderField = allowedSortFields.has(sortBy) ? sortBy : "updatedAt";

  const [tickets, total] = await Promise.all([
    prisma.ticket.findMany({
      where: where as never,
      orderBy: { [orderField]: sortOrder },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        department: { select: { id: true, name: true, slug: true } },
        assignedAdmin: { select: { id: true, fullName: true, email: true } },
        participant: {
          select: {
            id: true,
            hasTeamId: true,
            teamIdCode: true,
            email: true,
            teamName: true,
            verificationStatus: true,
          },
        },
        tagMappings: {
          include: { tag: true },
        },
        _count: {
          select: { messages: true, attachments: true },
        },
      },
    }),
    prisma.ticket.count({ where: where as never }),
  ]);

  const now = new Date();
  const enriched = tickets.map((t) => ({
    ...t,
    tags: t.tagMappings.map((m) => m.tag),
    sla: computeSlaMetrics(
      t.createdAt,
      t.firstRespondedAt,
      t.status,
      settings.responseWindowHours,
      now
    ),
  }));

  return NextResponse.json({
    tickets: enriched,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
}
