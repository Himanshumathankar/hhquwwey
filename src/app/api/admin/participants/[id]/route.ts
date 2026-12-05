import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  const existing = await prisma.participant.findUnique({
    where: { id },
    include: { _count: { select: { tickets: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.participant.delete({ where: { id } });
    if (existing.teamId) {
      const remaining = await tx.participant.count({ where: { teamId: existing.teamId } });
      if (remaining === 0) {
        await tx.team.delete({ where: { id: existing.teamId } }).catch(() => {});
      }
    }
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "TEAM_DELETED",
    entityType: "participant",
    entityId: id,
    oldValue: existing.teamIdCode || existing.email || existing.teamName || id,
    metadata: { deletedTicketCount: existing._count.tickets },
  });

  return NextResponse.json({ success: true });
}
