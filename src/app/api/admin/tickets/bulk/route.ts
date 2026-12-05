import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { recordAuditLog } from "@/lib/services/audit-service";
import { TicketPriority, TicketStatus } from "@prisma/client";
import { z } from "zod";

const bulkSchema = z.object({
  ticketIds: z.array(z.string().min(1)).min(1).max(100),
  action: z.enum(["ASSIGN", "STATUS", "PRIORITY", "CATEGORY", "ADD_TAG", "CLOSE"]),
  assignedAdminId: z.string().nullable().optional(),
  status: z.nativeEnum(TicketStatus).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
  categoryId: z.string().optional(),
  tagName: z.string().trim().min(1).max(40).optional(),
});

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.TICKETS_BULK_ACTIONS);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const body = await request.json().catch(() => null);
  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid bulk payload" }, { status: 400 });
  }

  const { ticketIds, action, assignedAdminId, status, priority, categoryId, tagName } = parsed.data;

  if (action === "ASSIGN") {
    await prisma.ticket.updateMany({
      where: { id: { in: ticketIds } },
      data: { assignedAdminId: assignedAdminId || null },
    });
  } else if (action === "STATUS" && status) {
    await prisma.ticket.updateMany({
      where: { id: { in: ticketIds } },
      data: {
        status,
        ...(status === "RESOLVED" ? { resolvedAt: new Date() } : {}),
        ...(status === "CLOSED" ? { closedAt: new Date() } : {}),
      },
    });
  } else if (action === "CLOSE") {
    await prisma.ticket.updateMany({
      where: { id: { in: ticketIds } },
      data: { status: "CLOSED", closedAt: new Date() },
    });
  } else if (action === "PRIORITY" && priority) {
    await prisma.ticket.updateMany({
      where: { id: { in: ticketIds } },
      data: { priority },
    });
  } else if (action === "CATEGORY" && categoryId) {
    await prisma.ticket.updateMany({
      where: { id: { in: ticketIds } },
      data: { categoryId },
    });
  } else if (action === "ADD_TAG" && tagName) {
    const tag = await prisma.ticketTag.upsert({
      where: { name: tagName },
      update: {},
      create: { name: tagName },
    });
    for (const ticketId of ticketIds) {
      await prisma.ticketTagMapping.upsert({
        where: { ticketId_tagId: { ticketId, tagId: tag.id } },
        update: {},
        create: { ticketId, tagId: tag.id },
      });
    }
  } else {
    return NextResponse.json({ error: "Missing parameters for bulk action" }, { status: 400 });
  }

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: `BULK_TICKET_${action}`,
    entityType: "ticket",
    metadata: { ticketIds, action, assignedAdminId, status, priority, categoryId, tagName },
  });

  return NextResponse.json({ success: true, updatedCount: ticketIds.length });
}
