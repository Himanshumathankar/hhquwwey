import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { recordAuditLog } from "@/lib/services/audit-service";
import { VerificationStatus } from "@prisma/client";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  const body = (await request.json().catch(() => ({}))) as {
    verificationStatus?: VerificationStatus;
  };

  if (
    !body.verificationStatus ||
    !Object.values(VerificationStatus).includes(body.verificationStatus)
  ) {
    return NextResponse.json({ error: "Invalid verification status" }, { status: 400 });
  }

  const existing = await prisma.participant.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Participant not found" }, { status: 404 });
  }

  const updated = await prisma.participant.update({
    where: { id },
    data: { verificationStatus: body.verificationStatus },
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "PARTICIPANT_VERIFICATION_UPDATED",
    entityType: "participant",
    entityId: id,
    oldValue: existing.verificationStatus,
    newValue: body.verificationStatus,
  });

  return NextResponse.json({ participant: updated });
}
