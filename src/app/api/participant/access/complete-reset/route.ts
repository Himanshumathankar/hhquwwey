import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { teamIdCodeSchema, teamPasswordSchema } from "@/lib/validation";
import {
  generateRecoveryKey,
  hashPassword,
  hashRecoveryKey,
  verifyPassword,
} from "@/lib/crypto";
import {
  createParticipantSession,
  setParticipantSessionCookie,
} from "@/lib/auth/participant";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";
import { z } from "zod";

const completeResetSchema = z
  .object({
    teamIdCode: teamIdCodeSchema,
    temporaryPassword: z.string().min(1, "Temporary password is required"),
    newPassword: teamPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "New password and Confirm Password do not match",
    path: ["confirmPassword"],
  });

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkMemoryRateLimit(`complete_reset:${ip}`, 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = completeResetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid password reset details" },
      { status: 400 }
    );
  }

  const { teamIdCode, temporaryPassword, newPassword } = parsed.data;
  const participant = await prisma.participant.findUnique({
    where: { teamIdCode },
  });

  if (participant?.isSuspended) {
    return NextResponse.json(
      {
        suspended: true,
        error: "This Team ID is suspended. Please contact the coordinators.",
      },
      { status: 403 }
    );
  }

  if (
    !participant ||
    !participant.passwordHash ||
    !participant.mustChangePassword ||
    !(await verifyPassword(temporaryPassword, participant.passwordHash))
  ) {
    return NextResponse.json(
      { error: "Invalid Team ID or temporary password." },
      { status: 401 }
    );
  }

  const newPasswordHash = await hashPassword(newPassword);
  const recoveryKey = generateRecoveryKey();
  const recoveryKeyHash = hashRecoveryKey(recoveryKey);
  const recoveryKeyPrefix = recoveryKey.slice(0, 13);

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.participant.update({
      where: { id: participant.id },
      data: {
        passwordHash: newPasswordHash,
        mustChangePassword: false,
        recoveryKeyHash,
        recoveryKeyPrefix,
      },
      select: {
        id: true,
        hasTeamId: true,
        teamIdCode: true,
        email: true,
        teamName: true,
        fullName: true,
        recoveryKeyPrefix: true,
        createdAt: true,
      },
    });
    await tx.participantSession.deleteMany({
      where: { participantId: participant.id },
    });
    return p;
  });

  const session = await createParticipantSession(updated.id, {
    userAgent: request.headers.get("user-agent"),
    ipAddress: ip,
  });
  await setParticipantSessionCookie(session.rawToken, session.expiresAt);

  return NextResponse.json({
    participant: updated,
    recoveryKey,
  });
}
