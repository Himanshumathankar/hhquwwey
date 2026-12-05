import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  const body = (await request.json().catch(() => ({}))) as { isSuspended?: boolean };
  const existing = await prisma.participant.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  const nextSuspended =
    typeof body.isSuspended === "boolean" ? body.isSuspended : !existing.isSuspended;

  await prisma.$transaction(async (tx) => {
    await tx.participant.update({
      where: { id },
      data: { isSuspended: nextSuspended },
    });
    if (nextSuspended) {
      await tx.participantSession.deleteMany({ where: { participantId: id } });
    }
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: nextSuspended ? "TEAM_ID_SUSPENDED" : "TEAM_ID_UNSUSPENDED",
    entityType: "participant",
    entityId: id,
    oldValue: String(existing.isSuspended),
    newValue: String(nextSuspended),
    metadata: { teamIdCode: existing.teamIdCode, teamName: existing.teamName },
  });

  return NextResponse.json({ isSuspended: nextSuspended });
}
