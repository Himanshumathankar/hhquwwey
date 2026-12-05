import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { noTeamIdAccessSchema } from "@/lib/validation";
import { generateRecoveryKey, hashRecoveryKey } from "@/lib/crypto";
import {
  createParticipantSession,
  getParticipantSession,
  setParticipantSessionCookie,
} from "@/lib/auth/participant";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";
import { ensureSystemBootstrap } from "@/lib/services/bootstrap-service";

export async function POST(request: NextRequest) {
  await ensureSystemBootstrap();
  const ip = getClientIp(request.headers);
  const rl = checkMemoryRateLimit(`participant_access:${ip}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many access attempts. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = noTeamIdAccessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input" },
      { status: 400 }
    );
  }

  const { email, teamName } = parsed.data;
  const currentSession = await getParticipantSession();

  const existing = await prisma.participant.findFirst({
    where: {
      hasTeamId: false,
      email,
      teamName: { equals: teamName, mode: "insensitive" },
    },
  });

  if (existing) {
    if (currentSession && currentSession.participant.id === existing.id) {
      return NextResponse.json({
        participant: currentSession.participant,
        recoveryKey: null,
        isNewProfile: false,
      });
    }

    return NextResponse.json(
      {
        requiresRecoveryKey: true,
        error:
          "A support profile already exists for this email and team name. Please enter your Recovery Key to restore access on this device.",
      },
      { status: 409 }
    );
  }

  const recoveryKey = generateRecoveryKey();
  const recoveryKeyHash = hashRecoveryKey(recoveryKey);
  const recoveryKeyPrefix = recoveryKey.slice(0, 13);

  const participant = await prisma.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: {
        teamName,
        verificationStatus: "UNVERIFIED",
      },
    });

    return tx.participant.create({
      data: {
        hasTeamId: false,
        email,
        teamName,
        teamId: team.id,
        verificationStatus: "UNVERIFIED",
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
  });

  const session = await createParticipantSession(participant.id, {
    userAgent: request.headers.get("user-agent"),
    ipAddress: ip,
  });
  await setParticipantSessionCookie(session.rawToken, session.expiresAt);

  return NextResponse.json({
    participant,
    recoveryKey,
    isNewProfile: true,
  });
}
