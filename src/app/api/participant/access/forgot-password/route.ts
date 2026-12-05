import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { teamIdForgotPasswordSchema } from "@/lib/validation";
import { hashPassword, verifyRecoveryKey } from "@/lib/crypto";
import {
  createParticipantSession,
  setParticipantSessionCookie,
} from "@/lib/auth/participant";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkMemoryRateLimit(`participant_forgot_pw:${ip}`, 15, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many password reset attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = teamIdForgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid reset details" },
      { status: 400 }
    );
  }

  const { teamIdCode, recoveryKey, newPassword } = parsed.data;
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

  if (!participant || !verifyRecoveryKey(recoveryKey, participant.recoveryKeyHash)) {
    return NextResponse.json(
      { error: "Invalid Team ID or Recovery Key." },
      { status: 401 }
    );
  }

  const newPasswordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.participant.update({
      where: { id: participant.id },
      data: { passwordHash: newPasswordHash },
    }),
    prisma.participantSession.deleteMany({
      where: { participantId: participant.id },
    }),
  ]);

  const session = await createParticipantSession(participant.id, {
    userAgent: request.headers.get("user-agent"),
    ipAddress: ip,
  });
  await setParticipantSessionCookie(session.rawToken, session.expiresAt);

  return NextResponse.json({
    success: true,
    participant: {
      id: participant.id,
      hasTeamId: participant.hasTeamId,
      teamIdCode: participant.teamIdCode,
      email: participant.email,
      teamName: participant.teamName,
      fullName: participant.fullName,
      recoveryKeyPrefix: participant.recoveryKeyPrefix,
      createdAt: participant.createdAt,
    },
  });
}
