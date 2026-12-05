import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/admin";
import { PERMISSIONS, STATUS_LABELS } from "@/lib/constants";
import { adminReplySchema } from "@/lib/validation";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  const body = await request.json().catch(() => null);
  const parsed = adminReplySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid message payload" },
      { status: 400 }
    );
  }

  const { body: messageBody, visibility, newStatus } = parsed.data;

  if (visibility === "PUBLIC" && !hasPermission(admin, PERMISSIONS.TICKETS_REPLY_PUBLIC)) {
    return NextResponse.json({ error: "Missing permission to send public replies" }, { status: 403 });
  }
  if (visibility === "INTERNAL" && !hasPermission(admin, PERMISSIONS.TICKETS_ADD_INTERNAL_NOTE)) {
    return NextResponse.json({ error: "Missing permission to add internal notes" }, { status: 403 });
  }

  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const now = new Date();
  const message = await prisma.$transaction(async (tx) => {
    const msg = await tx.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        senderType: "ADMIN",
        visibility,
        adminUserId: admin.id,
        senderName: admin.fullName,
        body: messageBody,
      },
      include: {
        adminUser: { select: { id: true, fullName: true, email: true } },
      },
    });

    const ticketUpdate: Record<string, unknown> = {};
    if (visibility === "PUBLIC") {
      ticketUpdate.hasUnreadSupportResponse = true;
      ticketUpdate.lastAdminMessageAt = now;
      if (!ticket.firstRespondedAt) {
        ticketUpdate.firstRespondedAt = now;
      }
      if (!newStatus && ticket.status === "OPEN") {
        ticketUpdate.status = "IN_PROGRESS";
      }
    }

    if (newStatus && newStatus !== ticket.status) {
      ticketUpdate.status = newStatus;
      if (newStatus === "RESOLVED") ticketUpdate.resolvedAt = now;
      if (newStatus === "CLOSED") ticketUpdate.closedAt = now;
    }

    if (Object.keys(ticketUpdate).length > 0) {
      await tx.ticket.update({
        where: { id: ticket.id },
        data: ticketUpdate,
      });
    }

    await tx.ticketActivityLog.create({
      data: {
        ticketId: ticket.id,
        actorType: "ADMIN",
        actorId: admin.id,
        actorName: admin.fullName,
        action: visibility === "PUBLIC" ? "PUBLIC_REPLY_SENT" : "INTERNAL_NOTE_ADDED",
        isPublic: visibility === "PUBLIC",
      },
    });

    if (newStatus && newStatus !== ticket.status) {
      await tx.ticketActivityLog.create({
        data: {
          ticketId: ticket.id,
          actorType: "ADMIN",
          actorId: admin.id,
          actorName: admin.fullName,
          action: "STATUS_CHANGED",
          fieldName: "status",
          oldValue: STATUS_LABELS[ticket.status],
          newValue: STATUS_LABELS[newStatus],
          isPublic: true,
        },
      });
    }

    return msg;
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: visibility === "PUBLIC" ? "TICKET_PUBLIC_REPLY" : "TICKET_INTERNAL_NOTE",
    entityType: "ticket",
    entityId: ticket.id,
  });

  return NextResponse.json({ message }, { status: 201 });
}
