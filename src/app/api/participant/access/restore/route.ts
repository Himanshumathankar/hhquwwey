import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { restoreAccessSchema, normalizeTeamId } from "@/lib/validation";
import { verifyRecoveryKey } from "@/lib/crypto";
import {
  createParticipantSession,
  setParticipantSessionCookie,
} from "@/lib/auth/participant";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkMemoryRateLimit(`participant_restore:${ip}`, 15, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many restore attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = restoreAccessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid restore details" },
      { status: 400 }
    );
  }

  const { identifier, teamName, recoveryKey } = parsed.data;
  const trimmedId = identifier.trim();

  let participant = await prisma.participant.findUnique({
    where: { teamIdCode: normalizeTeamId(trimmedId) },
  });

  if (!participant) {
    participant = await prisma.participant.findFirst({
      where: {
        email: trimmedId.toLowerCase(),
        ...(teamName ? { teamName: { equals: teamName.trim(), mode: "insensitive" } } : {}),
      },
    });
  }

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
      { error: "Invalid Team ID/email or Recovery Key." },
      { status: 401 }
    );
  }

  const session = await createParticipantSession(participant.id, {
    userAgent: request.headers.get("user-agent"),
    ipAddress: ip,
  });
  await setParticipantSessionCookie(session.rawToken, session.expiresAt);

  return NextResponse.json({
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
    restored: true,
  });
}
