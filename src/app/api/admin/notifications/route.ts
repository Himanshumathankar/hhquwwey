import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { getAppSettings } from "@/lib/settings";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const settings = await getAppSettings();
  const cutoff = new Date(Date.now() - settings.responseWindowHours * 60 * 60 * 1000);

  // Single-query check for overdue tickets missing an OVERDUE_TICKET notification
  const overdueTickets = await prisma.ticket.findMany({
    where: {
      firstRespondedAt: null,
      status: { notIn: ["RESOLVED", "CLOSED"] },
      createdAt: { lt: cutoff },
      notifications: { none: { type: "OVERDUE_TICKET" } },
    },
    select: { id: true, ticketNumber: true, subject: true, assignedAdminId: true },
    take: 20,
  });

  if (overdueTickets.length > 0) {
    await prisma.adminNotification.createMany({
      data: overdueTickets.map((t) => ({
        ticketId: t.id,
        adminUserId: t.assignedAdminId ?? null,
        type: "OVERDUE_TICKET",
        title: `3h Target Exceeded: ${t.ticketNumber}`,
        message: `"${t.subject}" has been waiting longer than ${settings.responseWindowHours} hours for a first response.`,
      })),
    });
  }

  const notifications = await prisma.adminNotification.findMany({
    where: {
      OR: [{ adminUserId: admin.id }, { adminUserId: null }],
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    markAllRead?: boolean;
  };

  if (body.markAllRead) {
    await prisma.adminNotification.updateMany({
      where: {
        OR: [{ adminUserId: admin.id }, { adminUserId: null }],
        isRead: false,
      },
      data: { isRead: true },
    });
  } else if (body.id) {
    await prisma.adminNotification.updateMany({
      where: {
        id: body.id,
        OR: [{ adminUserId: admin.id }, { adminUserId: null }],
      },
      data: { isRead: true },
    });
  }

  return NextResponse.json({ success: true });
}
