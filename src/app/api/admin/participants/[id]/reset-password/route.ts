import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { generateTemporaryPassword, hashPassword } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  const participant = await prisma.participant.findUnique({ where: { id } });
  if (!participant) {
    return NextResponse.json({ error: "Participant not found" }, { status: 404 });
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  await prisma.$transaction([
    prisma.participant.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
      },
    }),
    prisma.participantSession.deleteMany({
      where: { participantId: id },
    }),
  ]);

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "PARTICIPANT_PASSWORD_RESET_BY_ADMIN",
    entityType: "participant",
    entityId: id,
    newValue: participant.teamIdCode || participant.email || id,
  });

  return NextResponse.json({
    temporaryPassword,
    teamIdCode: participant.teamIdCode,
    teamName: participant.teamName,
  });
}
