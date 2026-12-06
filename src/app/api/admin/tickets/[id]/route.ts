import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/admin";
import { PERMISSIONS } from "@/lib/constants";
import { getAppSettings } from "@/lib/settings";
import { computeSlaMetrics } from "@/lib/time";
import { transitionTicketStatus, updateTicketPriority } from "@/lib/services/ticket-service";
import { recordAuditLog } from "@/lib/services/audit-service";
import { TicketPriority, TicketStatus } from "@prisma/client";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const canViewAll = hasPermission(admin, PERMISSIONS.TICKETS_VIEW_ALL);
  const canViewAssigned = hasPermission(admin, PERMISSIONS.TICKETS_VIEW_ASSIGNED);
  if (!canViewAll && !canViewAssigned) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { id } = await context.params;
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      category: true,
      department: true,
      assignedAdmin: { select: { id: true, fullName: true, email: true } },
      duplicateOf: { select: { id: true, ticketNumber: true, subject: true, status: true } },
      duplicates: { select: { id: true, ticketNumber: true, subject: true, status: true } },
      participant: {
        select: {
          id: true,
          hasTeamId: true,
          teamIdCode: true,
          email: true,
          teamName: true,
          fullName: true,
          verificationStatus: true,
          createdAt: true,
        },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          adminUser: { select: { id: true, fullName: true, email: true } },
          attachments: true,
        },
      },
      activityLogs: {
        orderBy: { createdAt: "asc" },
      },
      tagMappings: {
        include: { tag: true },
      },
    },
  });

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  if (!canViewAll) {
    const allowed =
      ticket.assignedAdminId === admin.id ||
      ticket.assignedAdminId === null ||
      (ticket.departmentId && admin.departmentIds.includes(ticket.departmentId));
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const otherTickets = await prisma.ticket.findMany({
    where: {
      participantId: ticket.participantId,
      id: { not: ticket.id },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      ticketNumber: true,
      subject: true,
      status: true,
      priority: true,
      createdAt: true,
    },
  });

  const settings = await getAppSettings();
  const sla = computeSlaMetrics(
    ticket.createdAt,
    ticket.firstRespondedAt,
    ticket.status,
    settings.responseWindowHours
  );

  return NextResponse.json({
    ticket: {
      ...ticket,
      tags: ticket.tagMappings.map((m) => m.tag),
      sla,
    },
    otherTickets,
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  const existing = await prisma.ticket.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    status?: TicketStatus;
    priority?: TicketPriority;
    categoryId?: string;
    departmentId?: string | null;
    assignedAdminId?: string | null;
    isEscalated?: boolean;
    duplicateOfId?: string | null;
    addTag?: string;
    removeTagId?: string;
  };

  if (body.status && body.status !== existing.status) {
    const perm =
      body.status === "CLOSED"
        ? PERMISSIONS.TICKETS_CLOSE
        : body.status === "REOPENED"
          ? PERMISSIONS.TICKETS_REOPEN
          : PERMISSIONS.TICKETS_CHANGE_STATUS;
    if (!hasPermission(admin, perm)) {
      return NextResponse.json({ error: "Missing permission to change ticket status" }, { status: 403 });
    }
    try {
      await transitionTicketStatus({
        ticketId: id,
        newStatus: body.status,
        actorType: "ADMIN",
        actorId: admin.id,
        actorName: admin.fullName,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid status transition" },
        { status: 400 }
      );
    }
  }

  if (body.priority && body.priority !== existing.priority) {
    if (!hasPermission(admin, PERMISSIONS.TICKETS_CHANGE_PRIORITY)) {
      return NextResponse.json({ error: "Missing permission to change priority" }, { status: 403 });
    }
    await updateTicketPriority({
      ticketId: id,
      priority: body.priority,
      adminId: admin.id,
      adminName: admin.fullName,
    });
  }

  if (body.categoryId && body.categoryId !== existing.categoryId) {
    if (!hasPermission(admin, PERMISSIONS.TICKETS_CHANGE_CATEGORY)) {
      return NextResponse.json({ error: "Missing permission to change category" }, { status: 403 });
    }
    const cat = await prisma.ticketCategory.findUnique({ where: { id: body.categoryId } });
    if (!cat) return NextResponse.json({ error: "Category not found" }, { status: 400 });

    await prisma.$transaction([
      prisma.ticket.update({ where: { id }, data: { categoryId: body.categoryId } }),
      prisma.ticketActivityLog.create({
        data: {
          ticketId: id,
          actorType: "ADMIN",
          actorId: admin.id,
          actorName: admin.fullName,
          action: "CATEGORY_CHANGED",
          fieldName: "categoryId",
          oldValue: existing.categoryId,
          newValue: cat.name,
          isPublic: false,
        },
      }),
    ]);
  }

  if (body.assignedAdminId !== undefined && body.assignedAdminId !== existing.assignedAdminId) {
    if (!hasPermission(admin, PERMISSIONS.TICKETS_ASSIGN)) {
      return NextResponse.json({ error: "Missing permission to assign tickets" }, { status: 403 });
    }
    const targetAdmin = body.assignedAdminId
      ? await prisma.adminUser.findUnique({ where: { id: body.assignedAdminId } })
      : null;

    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id },
        data: { assignedAdminId: body.assignedAdminId || null },
      });
      await tx.ticketAssignment.create({
        data: {
          ticketId: id,
          adminUserId: body.assignedAdminId || null,
          assignedById: admin.id,
        },
      });
      await tx.ticketActivityLog.create({
        data: {
          ticketId: id,
          actorType: "ADMIN",
          actorId: admin.id,
          actorName: admin.fullName,
          action: "ASSIGNED_AGENT_CHANGED",
          fieldName: "assignedAdminId",
          oldValue: existing.assignedAdminId || "Unassigned",
          newValue: targetAdmin ? targetAdmin.fullName : "Unassigned",
          isPublic: false,
        },
      });
      if (targetAdmin && targetAdmin.id !== admin.id) {
        await tx.adminNotification.create({
          data: {
            ticketId: id,
            adminUserId: targetAdmin.id,
            type: "ASSIGNED_TICKET",
            title: `Ticket ${existing.ticketNumber} Assigned`,
            message: `${admin.fullName} assigned "${existing.subject}" to you.`,
          },
        });
      }
    });

    await recordAuditLog({
      adminUserId: admin.id,
      adminName: admin.fullName,
      action: "TICKET_ASSIGNED",
      entityType: "ticket",
      entityId: id,
      oldValue: existing.assignedAdminId || "Unassigned",
      newValue: targetAdmin?.fullName || "Unassigned",
    });
  }

  if (body.departmentId !== undefined && body.departmentId !== existing.departmentId) {
    if (!hasPermission(admin, PERMISSIONS.TICKETS_ASSIGN)) {
      return NextResponse.json({ error: "Missing permission to assign department" }, { status: 403 });
    }
    const dept = body.departmentId
      ? await prisma.department.findUnique({ where: { id: body.departmentId } })
      : null;
    await prisma.$transaction([
      prisma.ticket.update({
        where: { id },
        data: { departmentId: body.departmentId || null },
      }),
      prisma.ticketActivityLog.create({
        data: {
          ticketId: id,
          actorType: "ADMIN",
          actorId: admin.id,
          actorName: admin.fullName,
          action: "DEPARTMENT_CHANGED",
          fieldName: "departmentId",
          oldValue: existing.departmentId || "None",
          newValue: dept?.name || "None",
          isPublic: false,
        },
      }),
    ]);
  }

  if (typeof body.isEscalated === "boolean" && body.isEscalated !== existing.isEscalated) {
    if (!hasPermission(admin, PERMISSIONS.TICKETS_ESCALATE)) {
      return NextResponse.json({ error: "Missing permission to escalate" }, { status: 403 });
    }
    await prisma.$transaction(async (tx) => {
      await tx.ticket.update({
        where: { id },
        data: { isEscalated: body.isEscalated },
      });
      await tx.ticketActivityLog.create({
        data: {
          ticketId: id,
          actorType: "ADMIN",
          actorId: admin.id,
          actorName: admin.fullName,
          action: body.isEscalated ? "TICKET_ESCALATED" : "ESCALATION_CLEARED",
          isPublic: false,
        },
      });
      if (body.isEscalated) {
        await tx.adminNotification.create({
          data: {
            ticketId: id,
            type: "ESCALATED_TICKET",
            title: `Escalated: ${existing.ticketNumber}`,
            message: `${admin.fullName} escalated "${existing.subject}".`,
          },
        });
      }
    });
  }

  if (body.duplicateOfId !== undefined) {
    await prisma.ticket.update({
      where: { id },
      data: { duplicateOfId: body.duplicateOfId || null },
    });
  }

  if (body.addTag && body.addTag.trim()) {
    const tag = await prisma.ticketTag.upsert({
      where: { name: body.addTag.trim() },
      update: {},
      create: { name: body.addTag.trim() },
    });
    await prisma.ticketTagMapping.upsert({
      where: { ticketId_tagId: { ticketId: id, tagId: tag.id } },
      update: {},
      create: { ticketId: id, tagId: tag.id },
    });
  }

  if (body.removeTagId) {
    await prisma.ticketTagMapping
      .delete({
        where: { ticketId_tagId: { ticketId: id, tagId: body.removeTagId } },
      })
      .catch(() => {});
  }

  const updated = await prisma.ticket.findUnique({
    where: { id },
    include: {
      category: true,
      department: true,
      assignedAdmin: { select: { id: true, fullName: true, email: true } },
      tagMappings: { include: { tag: true } },
      activityLogs: { orderBy: { createdAt: "asc" } },
    },
  });

  return NextResponse.json({
    ticket: updated
      ? {
          ...updated,
          tags: updated.tagMappings.map((m) => m.tag),
        }
      : null,
  });
}
