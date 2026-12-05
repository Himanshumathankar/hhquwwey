import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { teamIdCodeSchema } from "@/lib/validation";
import { generateRecoveryKey, hashRecoveryKey } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/services/audit-service";
import { z } from "zod";

const commitRowSchema = z.object({
  teamIdCode: teamIdCodeSchema,
  email: z.string().trim().email().max(160).transform((v) => v.toLowerCase()),
  teamName: z.string().trim().min(2).max(120),
  action: z.enum(["APPROVE", "SKIP"]),
  existingId: z.string().nullable().optional(),
});

const commitSchema = z.object({
  rows: z.array(commitRowSchema).min(1).max(500),
  isFinalChunk: z.boolean().optional().default(true),
});

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.PARTICIPANTS_VERIFY);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const body = await request.json().catch(() => null);
  const parsed = commitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid import payload" },
      { status: 400 }
    );
  }

  const approvedRows = parsed.data.rows.filter((r) => r.action === "APPROVE");
  const skippedCount = parsed.data.rows.length - approvedRows.length;

  if (approvedRows.length === 0) {
    return NextResponse.json({ createdCount: 0, updatedCount: 0, skippedCount });
  }

  // Deduplicate within the chunk itself (last-wins)
  const dedupedMap = new Map<string, (typeof approvedRows)[number]>();
  for (const r of approvedRows) {
    dedupedMap.set(r.teamIdCode, r);
  }
  const uniqueApproved = Array.from(dedupedMap.values());

  const teamIdCodes = uniqueApproved.map((r) => r.teamIdCode);
  const emails = uniqueApproved.map((r) => r.email);

  // Scoped query only for rows in this chunk (fast!)
  const existingMatches = await prisma.participant.findMany({
    where: {
      OR: [
        { teamIdCode: { in: teamIdCodes } },
        { email: { in: emails } },
      ],
    },
    select: { id: true, teamIdCode: true, email: true, teamId: true },
  });

  const byId = new Map(existingMatches.map((p) => [p.id, p]));
  const byTeamId = new Map(
    existingMatches.filter((p) => p.teamIdCode).map((p) => [p.teamIdCode!.toUpperCase(), p])
  );
  const byEmail = new Map(
    existingMatches.filter((p) => p.email).map((p) => [p.email!.toLowerCase(), p])
  );

  const toUpdate: Array<{
    existingId: string;
    teamId: string | null;
    teamIdCode: string;
    email: string;
    teamName: string;
  }> = [];
  const toCreate: Array<{
    teamIdCode: string;
    email: string;
    teamName: string;
  }> = [];

  for (const row of uniqueApproved) {
    const match =
      (row.existingId ? byId.get(row.existingId) : undefined) ||
      byTeamId.get(row.teamIdCode) ||
      byEmail.get(row.email);

    if (match) {
      toUpdate.push({
        existingId: match.id,
        teamId: match.teamId,
        teamIdCode: row.teamIdCode,
        email: row.email,
        teamName: row.teamName,
      });
    } else {
      toCreate.push({
        teamIdCode: row.teamIdCode,
        email: row.email,
        teamName: row.teamName,
      });
    }
  }

  let createdCount = 0;
  let updatedCount = 0;

  if (toCreate.length > 0) {
    await prisma.team.createMany({
      data: toCreate.map((r) => ({
        teamIdCode: r.teamIdCode,
        teamName: r.teamName,
        verificationStatus: "MANUALLY_VERIFIED",
      })),
      skipDuplicates: true,
    });

    const createdTeams = await prisma.team.findMany({
      where: { teamIdCode: { in: toCreate.map((r) => r.teamIdCode) } },
      select: { id: true, teamIdCode: true },
    });
    const teamIdMap = new Map(
      createdTeams.filter((t) => t.teamIdCode).map((t) => [t.teamIdCode!, t.id])
    );

    const participantRes = await prisma.participant.createMany({
      data: toCreate.map((r) => {
        const rec = generateRecoveryKey();
        return {
          hasTeamId: true,
          teamIdCode: r.teamIdCode,
          email: r.email,
          teamName: r.teamName,
          teamId: teamIdMap.get(r.teamIdCode) ?? null,
          verificationStatus: "MANUALLY_VERIFIED",
          recoveryKeyHash: hashRecoveryKey(rec),
          recoveryKeyPrefix: rec.slice(0, 13),
        };
      }),
      skipDuplicates: true,
    });
    createdCount = participantRes.count;
  }

  if (toUpdate.length > 0) {
    await prisma.$transaction(
      toUpdate.flatMap((u) => [
        ...(u.teamId
          ? [
              prisma.team.update({
                where: { id: u.teamId },
                data: {
                  teamName: u.teamName,
                  teamIdCode: u.teamIdCode,
                  verificationStatus: "MANUALLY_VERIFIED",
                },
              }),
            ]
          : []),
        prisma.participant.update({
          where: { id: u.existingId },
          data: {
            hasTeamId: true,
            teamIdCode: u.teamIdCode,
            email: u.email,
            teamName: u.teamName,
            verificationStatus: "MANUALLY_VERIFIED",
          },
        }),
      ])
    );
    updatedCount = toUpdate.length;
  }

  if (parsed.data.isFinalChunk) {
    await recordAuditLog({
      adminUserId: admin.id,
      adminName: admin.fullName,
      action: "TEAMS_BULK_IMPORTED",
      entityType: "participant",
      metadata: { createdCount, updatedCount, skippedCount },
    });
  }

  return NextResponse.json({ createdCount, updatedCount, skippedCount });
}
