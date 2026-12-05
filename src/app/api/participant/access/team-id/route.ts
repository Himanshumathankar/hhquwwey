import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { teamIdAccessSchema, teamPasswordSchema } from "@/lib/validation";
import {
  generateRecoveryKey,
  hashPassword,
  hashRecoveryKey,
  verifyPassword,
} from "@/lib/crypto";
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

  const parsed = teamIdAccessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Team ID" },
      { status: 400 }
    );
  }

  const { teamIdCode, teamName, password, confirmPassword } = parsed.data;
  const currentSession = await getParticipantSession();

  const existing = await prisma.participant.findUnique({
    where: { teamIdCode },
  });

  if (existing) {
    if (existing.isSuspended) {
      return NextResponse.json(
        {
          suspended: true,
          error: "This Team ID is suspended. Please contact the coordinators.",
        },
        { status: 403 }
      );
    }
    if (existing.passwordHash) {
      if (!password) {
        return NextResponse.json(
          { error: "Please enter your team password." },
          { status: 400 }
        );
      }
      const valid = await verifyPassword(password, existing.passwordHash);
      if (!valid) {
        return NextResponse.json(
          { error: "Incorrect password for this Team ID." },
          { status: 401 }
        );
      }

      if (existing.mustChangePassword) {
        return NextResponse.json({
          requiresPasswordChange: true,
          teamIdCode: existing.teamIdCode,
        });
      }

      const session = await createParticipantSession(existing.id, {
        userAgent: request.headers.get("user-agent"),
        ipAddress: ip,
      });
      await setParticipantSessionCookie(session.rawToken, session.expiresAt);

      return NextResponse.json({
        participant: {
          id: existing.id,
          hasTeamId: existing.hasTeamId,
          teamIdCode: existing.teamIdCode,
          email: existing.email,
          teamName: existing.teamName,
          fullName: existing.fullName,
          recoveryKeyPrefix: existing.recoveryKeyPrefix,
          createdAt: existing.createdAt,
        },
        recoveryKey: null,
        isNewProfile: false,
      });
    }

    if (currentSession && currentSession.participant.id === existing.id) {
      return NextResponse.json({
        participant: currentSession.participant,
        recoveryKey: null,
        isNewProfile: false,
      });
    }

    // Pre-imported team setting their password for the first time
    const passCheck = teamPasswordSchema.safeParse(password || "");
    if (!passCheck.success) {
      return NextResponse.json(
        { error: passCheck.error.issues[0]?.message || "Invalid password" },
        { status: 400 }
      );
    }
    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Password and Confirm Password do not match." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(passCheck.data);
    const recoveryKey = generateRecoveryKey();
    const recoveryKeyHash = hashRecoveryKey(recoveryKey);
    const recoveryKeyPrefix = recoveryKey.slice(0, 13);

    const updated = await prisma.participant.update({
      where: { id: existing.id },
      data: {
        passwordHash,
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

    const session = await createParticipantSession(updated.id, {
      userAgent: request.headers.get("user-agent"),
      ipAddress: ip,
    });
    await setParticipantSessionCookie(session.rawToken, session.expiresAt);

    return NextResponse.json({
      participant: updated,
      recoveryKey,
      isNewProfile: true,
    });
  }

  // New Team ID profile: require strong password (> 8 chars + special char) and confirmation
  const passCheck = teamPasswordSchema.safeParse(password || "");
  if (!passCheck.success) {
    return NextResponse.json(
      { error: passCheck.error.issues[0]?.message || "Invalid password" },
      { status: 400 }
    );
  }
  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "Password and Confirm Password do not match." },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(passCheck.data);
  const recoveryKey = generateRecoveryKey();
  const recoveryKeyHash = hashRecoveryKey(recoveryKey);
  const recoveryKeyPrefix = recoveryKey.slice(0, 13);

  const participant = await prisma.$transaction(async (tx) => {
    const team = await tx.team.upsert({
      where: { teamIdCode },
      update: teamName ? { teamName } : {},
      create: {
        teamIdCode,
        teamName: teamName || `Team ${teamIdCode}`,
        verificationStatus: "UNVERIFIED",
      },
    });

    return tx.participant.create({
      data: {
        hasTeamId: true,
        teamIdCode,
        teamName: teamName || null,
        teamId: team.id,
        verificationStatus: "UNVERIFIED",
        passwordHash,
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
