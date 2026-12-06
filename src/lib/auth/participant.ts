import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { generateRandomToken, hashToken } from "@/lib/crypto";

export const PARTICIPANT_COOKIE_NAME = "hh_participant_session";
const SESSION_TTL_DAYS = 14;

export interface AuthenticatedParticipant {
  sessionId: string;
  participant: {
    id: string;
    hasTeamId: boolean;
    teamIdCode: string | null;
    email: string | null;
    teamName: string | null;
    fullName: string | null;
    recoveryKeyPrefix: string;
    createdAt: Date;
  };
}

export async function createParticipantSession(
  participantId: string,
  meta?: { userAgent?: string | null; ipAddress?: string | null }
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.participantSession.create({
    data: {
      participantId,
      tokenHash,
      userAgent: meta?.userAgent?.slice(0, 255) || null,
      ipAddress: meta?.ipAddress || null,
      expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

export async function setParticipantSessionCookie(rawToken: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(PARTICIPANT_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearParticipantSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(PARTICIPANT_COOKIE_NAME);
}

export async function getParticipantSession(): Promise<AuthenticatedParticipant | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(PARTICIPANT_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.participantSession.findUnique({
    where: { tokenHash },
    include: {
      participant: {
        select: {
          id: true,
          hasTeamId: true,
          teamIdCode: true,
          email: true,
          teamName: true,
          fullName: true,
          isSuspended: true,
          recoveryKeyPrefix: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now() || session.participant.isSuspended) {
    await prisma.participantSession.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  // Throttle lastSeenAt updates to at most once every 5 minutes
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
    prisma.participantSession
      .update({
        where: { id: session.id },
        data: { lastSeenAt: new Date() },
      })
      .catch(() => {});
  }

  return {
    sessionId: session.id,
    participant: session.participant,
  };
}

export async function revokeCurrentParticipantSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(PARTICIPANT_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await prisma.participantSession.deleteMany({ where: { tokenHash } }).catch(() => {});
  }
  await clearParticipantSessionCookie();
}
