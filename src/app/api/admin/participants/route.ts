import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";

export async function GET(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VIEW);
  if (guard.errorResponse) return guard.errorResponse;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const verificationStatus = searchParams.get("verificationStatus")?.trim() || "";
  const activatedFilter = searchParams.get("activated")?.trim() || "";

  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { teamIdCode: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { teamName: { contains: q, mode: "insensitive" } },
      { fullName: { contains: q, mode: "insensitive" } },
    ];
  }
  if (verificationStatus) {
    where.verificationStatus = verificationStatus;
  }
  if (activatedFilter === "true") {
    where.OR = [{ passwordHash: { not: null } }, { sessions: { some: {} } }];
  } else if (activatedFilter === "false") {
    where.passwordHash = null;
    where.sessions = { none: {} };
  }

  const participants = await prisma.participant.findMany({
    where: where as never,
    orderBy: { createdAt: "desc" },
    take: 250,
    select: {
      id: true,
      hasTeamId: true,
      teamIdCode: true,
      email: true,
      teamName: true,
      fullName: true,
      verificationStatus: true,
      passwordHash: true,
      createdAt: true,
      sessions: {
        orderBy: { lastSeenAt: "desc" },
        take: 1,
        select: { lastSeenAt: true },
      },
      _count: { select: { tickets: true, sessions: true } },
    },
  });

  return NextResponse.json({
    participants: participants.map((p) => ({
      id: p.id,
      hasTeamId: p.hasTeamId,
      teamIdCode: p.teamIdCode,
      email: p.email,
      teamName: p.teamName,
      fullName: p.fullName,
      verificationStatus: p.verificationStatus,
      portalActivated: Boolean(p.passwordHash) || p._count.sessions > 0,
      lastActiveAt: p.sessions[0]?.lastSeenAt || p.createdAt,
      createdAt: p.createdAt,
      _count: { tickets: p._count.tickets },
    })),
  });
}
