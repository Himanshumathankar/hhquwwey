import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { teamIdCodeSchema } from "@/lib/validation";
import { generateRecoveryKey, hashRecoveryKey } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/services/audit-service";
import { z } from "zod";

const addSingleTeamSchema = z.object({
  teamIdCode: teamIdCodeSchema,
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(160)
    .transform((v) => v.toLowerCase()),
  teamName: z.string().trim().min(2, "Team name is required").max(120),
  verified: z.boolean().optional().default(true),
});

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
    take: 1000,
    select: {
      id: true,
      hasTeamId: true,
      teamIdCode: true,
      email: true,
      teamName: true,
      fullName: true,
      verificationStatus: true,
      isSuspended: true,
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
      isSuspended: p.isSuspended,
      portalActivated: Boolean(p.passwordHash) || p._count.sessions > 0,
      lastActiveAt: p.sessions[0]?.lastSeenAt || p.createdAt,
      createdAt: p.createdAt,
      _count: { tickets: p._count.tickets },
    })),
  });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const body = await request.json().catch(() => null);
  const parsed = addSingleTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid team details" },
      { status: 400 }
    );
  }

  const { teamIdCode, email, teamName, verified } = parsed.data;

  const [existingById, existingByEmail] = await Promise.all([
    prisma.participant.findUnique({ where: { teamIdCode } }),
    prisma.participant.findFirst({ where: { email: { equals: email, mode: "insensitive" } } }),
  ]);

  if (existingById) {
    return NextResponse.json(
      { error: `Team ID ${teamIdCode} already exists in the system.` },
      { status: 409 }
    );
  }
  if (existingByEmail) {
    return NextResponse.json(
      { error: `Email ${email} is already registered to another team (${existingByEmail.teamIdCode || existingByEmail.teamName}).` },
      { status: 409 }
    );
  }

  const rec = generateRecoveryKey();
  const verificationStatus = verified ? "MANUALLY_VERIFIED" : "UNVERIFIED";

  const created = await prisma.$transaction(async (tx) => {
    const team = await tx.team.upsert({
      where: { teamIdCode },
      update: { teamName, verificationStatus },
      create: { teamIdCode, teamName, verificationStatus },
    });

    return tx.participant.create({
      data: {
        hasTeamId: true,
        teamIdCode,
        email,
        teamName,
        teamId: team.id,
        verificationStatus,
        recoveryKeyHash: hashRecoveryKey(rec),
        recoveryKeyPrefix: rec.slice(0, 13),
      },
    });
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "TEAM_ADDED_MANUALLY",
    entityType: "participant",
    entityId: created.id,
    newValue: `${teamIdCode} (${teamName})`,
  });

  return NextResponse.json({ participant: created }, { status: 201 });
}
