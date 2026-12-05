import { prisma } from "@/lib/prisma";

export async function recordAuditLog(params: {
  adminUserId?: string | null;
  adminName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  return prisma.auditLog.create({
    data: {
      adminUserId: params.adminUserId ?? null,
      adminName: params.adminName,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      metadata: (params.metadata as never) ?? undefined,
      ipAddress: params.ipAddress ?? null,
    },
  });
}

export async function recordTicketActivity(params: {
  ticketId: string;
  actorType: "PARTICIPANT" | "ADMIN" | "SYSTEM";
  actorId?: string | null;
  actorName: string;
  action: string;
  fieldName?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  isPublic?: boolean;
}) {
  return prisma.ticketActivityLog.create({
    data: {
      ticketId: params.ticketId,
      actorType: params.actorType,
      actorId: params.actorId ?? null,
      actorName: params.actorName,
      action: params.action,
      fieldName: params.fieldName ?? null,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      isPublic: params.isPublic ?? false,
    },
  });
}
