import { prisma } from "@/lib/prisma";
import { getAppSettings } from "@/lib/settings";
import {
  ALLOWED_STATUS_TRANSITIONS,
  STATUS_LABELS,
} from "@/lib/constants";
import {
  TeamLeaderStatus,
  TicketPriority,
  TicketStatus,
} from "@prisma/client";
import { recordAuditLog } from "./audit-service";

export async function createTicketWithSequence(params: {
  participantId: string;
  teamId: string | null;
  categoryId: string;
  priority?: TicketPriority;
  teamLeaderStatus?: TeamLeaderStatus;
  submittedTeamName: string;
  submittedByName: string;
  subject: string;
  description: string;
  idempotencyKey?: string;
  attachments?: Array<{
    originalFilename: string;
    storedKey: string;
    mimeType: string;
    sizeBytes: number;
  }>;
}) {
  if (params.idempotencyKey) {
    const existing = await prisma.ticket.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      include: { category: true, attachments: true },
    });
    if (existing) {
      return { ticket: existing, duplicate: true };
    }
  }

  const [settings, category] = await Promise.all([
    getAppSettings(),
    prisma.ticketCategory.findUnique({ where: { id: params.categoryId } }),
  ]);

  if (!settings.allowNewSubmissions) {
    throw new Error("NEW_SUBMISSIONS_DISABLED");
  }
  if (!category || !category.isActive) {
    throw new Error("INVALID_CATEGORY");
  }

  const departmentId =
    settings.autoCategoryRouting && category.defaultDepartmentId
      ? category.defaultDepartmentId
      : null;

  const ticket = await prisma.$transaction(async (tx) => {
    // Lock-free native PostgreSQL sequence (non-blocking under high concurrency)
    const seqRows = await tx.$queryRaw<Array<{ next_val: bigint }>>`
      SELECT nextval('hh_ticket_seq') AS next_val
    `;
    const seqValue = Number(seqRows[0]?.next_val ?? 1);

    const prefix = settings.ticketIdPrefix || "HH27-SUP";
    const ticketNumber = `${prefix}-${String(seqValue).padStart(6, "0")}`;

    const created = await tx.ticket.create({
      data: {
        ticketNumber,
        participantId: params.participantId,
        teamId: params.teamId,
        categoryId: params.categoryId,
        departmentId,
        teamLeaderStatus: params.teamLeaderStatus || "NOT_APPLICABLE",
        submittedTeamName: params.submittedTeamName,
        submittedByName: params.submittedByName,
        subject: params.subject,
        description: params.description,
        status: "OPEN",
        priority: params.priority || settings.defaultPriority || "NORMAL",
        idempotencyKey: params.idempotencyKey || null,
      },
      include: {
        category: true,
      },
    });

    const initialMsg = await tx.ticketMessage.create({
      data: {
        ticketId: created.id,
        senderType: "PARTICIPANT",
        visibility: "PUBLIC",
        senderName: params.submittedByName,
        body: params.description,
      },
    });

    if (params.attachments && params.attachments.length > 0) {
      await tx.ticketAttachment.createMany({
        data: params.attachments.map((att) => ({
          ticketId: created.id,
          messageId: initialMsg.id,
          originalFilename: att.originalFilename,
          storedKey: att.storedKey,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          isPublic: true,
          uploadedByType: "PARTICIPANT",
        })),
      });
    }

    await tx.ticketActivityLog.create({
      data: {
        ticketId: created.id,
        actorType: "PARTICIPANT",
        actorName: params.submittedByName,
        action: "TICKET_CREATED",
        newValue: ticketNumber,
        isPublic: true,
      },
    });

    // Update participant's latest teamName / fullName if helpful
    await tx.participant.update({
      where: { id: params.participantId },
      data: {
        teamName: params.submittedTeamName,
        fullName: params.submittedByName,
      },
    });

    // Notify all active admins / department members of new ticket
    await tx.adminNotification.create({
      data: {
        ticketId: created.id,
        type: "NEW_TICKET",
        title: `New Ticket ${ticketNumber}`,
        message: `${params.submittedTeamName} submitted: "${params.subject}" (${category.name})`,
      },
    });

    return created;
  });

  return { ticket, duplicate: false };
}

export async function claimTicketConcurrencySafe(params: {
  ticketId: string;
  adminId: string;
  adminName: string;
}) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.ticket.updateMany({
      where: {
        id: params.ticketId,
        assignedAdminId: null,
      },
      data: {
        assignedAdminId: params.adminId,
        status: "IN_PROGRESS",
      },
    });

    if (result.count === 0) {
      const current = await tx.ticket.findUnique({
        where: { id: params.ticketId },
        include: { assignedAdmin: { select: { id: true, fullName: true } } },
      });
      if (!current) throw new Error("TICKET_NOT_FOUND");
      if (current.assignedAdminId === params.adminId) {
        return { alreadyClaimedBySelf: true, ticket: current };
      }
      throw new Error(
        `CONFLICT_ALREADY_ASSIGNED:${current.assignedAdmin?.fullName || "another agent"}`
      );
    }

    await tx.ticketAssignment.create({
      data: {
        ticketId: params.ticketId,
        adminUserId: params.adminId,
        assignedById: params.adminId,
        note: "Self-claimed unassigned ticket",
      },
    });

    await tx.ticketActivityLog.create({
      data: {
        ticketId: params.ticketId,
        actorType: "ADMIN",
        actorId: params.adminId,
        actorName: params.adminName,
        action: "ASSIGNMENT_CLAIMED",
        fieldName: "assignedAdminId",
        oldValue: "Unassigned",
        newValue: params.adminName,
        isPublic: false,
      },
    });

    const updated = await tx.ticket.findUnique({
      where: { id: params.ticketId },
      include: { assignedAdmin: { select: { id: true, fullName: true, email: true } } },
    });

    return { alreadyClaimedBySelf: false, ticket: updated };
  });
}

export async function transitionTicketStatus(params: {
  ticketId: string;
  newStatus: TicketStatus;
  actorType: "ADMIN" | "PARTICIPANT";
  actorId?: string | null;
  actorName: string;
  force?: boolean;
}) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: params.ticketId },
  });
  if (!ticket) throw new Error("TICKET_NOT_FOUND");

  if (ticket.status === params.newStatus) {
    return ticket;
  }

  const allowed = ALLOWED_STATUS_TRANSITIONS[ticket.status] || [];
  if (!params.force && !allowed.includes(params.newStatus)) {
    throw new Error(
      `INVALID_TRANSITION:Cannot transition from ${STATUS_LABELS[ticket.status]} to ${STATUS_LABELS[params.newStatus]}`
    );
  }

  const now = new Date();
  const data: Record<string, unknown> = {
    status: params.newStatus,
  };

  if (params.newStatus === "RESOLVED") data.resolvedAt = now;
  if (params.newStatus === "CLOSED") data.closedAt = now;
  if (params.newStatus === "REOPENED") data.reopenedAt = now;

  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.ticket.update({
      where: { id: params.ticketId },
      data,
    });

    await tx.ticketActivityLog.create({
      data: {
        ticketId: params.ticketId,
        actorType: params.actorType,
        actorId: params.actorId ?? null,
        actorName: params.actorName,
        action: "STATUS_CHANGED",
        fieldName: "status",
        oldValue: STATUS_LABELS[ticket.status],
        newValue: STATUS_LABELS[params.newStatus],
        isPublic: true,
      },
    });

    if (params.newStatus === "REOPENED") {
      await tx.adminNotification.create({
        data: {
          ticketId: ticket.id,
          adminUserId: ticket.assignedAdminId ?? null,
          type: "REOPENED_TICKET",
          title: `Ticket ${ticket.ticketNumber} Reopened`,
          message: `${params.actorName} reopened ticket "${ticket.subject}".`,
        },
      });
    }

    return t;
  });

  if (params.actorType === "ADMIN") {
    await recordAuditLog({
      adminUserId: params.actorId,
      adminName: params.actorName,
      action: "TICKET_STATUS_UPDATED",
      entityType: "ticket",
      entityId: ticket.id,
      oldValue: ticket.status,
      newValue: params.newStatus,
    });
  }

  return updated;
}

export async function updateTicketPriority(params: {
  ticketId: string;
  priority: TicketPriority;
  adminId: string;
  adminName: string;
}) {
  const ticket = await prisma.ticket.findUnique({ where: { id: params.ticketId } });
  if (!ticket) throw new Error("TICKET_NOT_FOUND");

  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.ticket.update({
      where: { id: params.ticketId },
      data: { priority: params.priority },
    });

    await tx.ticketActivityLog.create({
      data: {
        ticketId: params.ticketId,
        actorType: "ADMIN",
        actorId: params.adminId,
        actorName: params.adminName,
        action: "PRIORITY_CHANGED",
        fieldName: "priority",
        oldValue: ticket.priority,
        newValue: params.priority,
        isPublic: false,
      },
    });

    return t;
  });

  await recordAuditLog({
    adminUserId: params.adminId,
    adminName: params.adminName,
    action: "TICKET_PRIORITY_UPDATED",
    entityType: "ticket",
    entityId: ticket.id,
    oldValue: ticket.priority,
    newValue: params.priority,
  });

  return updated;
}
