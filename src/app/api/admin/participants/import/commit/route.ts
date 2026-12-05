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
  rows: z.array(commitRowSchema).min(1).max(2000),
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

  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const row of parsed.data.rows) {
    if (row.action === "SKIP") {
      skippedCount++;
      continue;
    }

    const existing = row.existingId
      ? await prisma.participant.findUnique({ where: { id: row.existingId } })
      : await prisma.participant.findFirst({
          where: {
            OR: [
              { teamIdCode: row.teamIdCode },
              { email: { equals: row.email, mode: "insensitive" } },
            ],
          },
        });

    if (existing) {
      await prisma.$transaction(async (tx) => {
        if (existing.teamId) {
          await tx.team.update({
            where: { id: existing.teamId },
            data: { teamName: row.teamName, teamIdCode: row.teamIdCode },
          });
        }
        await tx.participant.update({
          where: { id: existing.id },
          data: {
            hasTeamId: true,
            teamIdCode: row.teamIdCode,
            email: row.email,
            teamName: row.teamName,
          },
        });
      });
      updatedCount++;
    } else {
      const rec = generateRecoveryKey();
      await prisma.$transaction(async (tx) => {
        const team = await tx.team.upsert({
          where: { teamIdCode: row.teamIdCode },
          update: { teamName: row.teamName, verificationStatus: "MANUALLY_VERIFIED" },
          create: {
            teamIdCode: row.teamIdCode,
            teamName: row.teamName,
            verificationStatus: "MANUALLY_VERIFIED",
          },
        });

        await tx.participant.create({
          data: {
            hasTeamId: true,
            teamIdCode: row.teamIdCode,
            email: row.email,
            teamName: row.teamName,
            teamId: team.id,
            verificationStatus: "MANUALLY_VERIFIED",
            recoveryKeyHash: hashRecoveryKey(rec),
            recoveryKeyPrefix: rec.slice(0, 13),
          },
        });
      });
      createdCount++;
    }
  }

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "TEAMS_BULK_IMPORTED",
    entityType: "participant",
    metadata: { createdCount, updatedCount, skippedCount },
  });

  return NextResponse.json({ createdCount, updatedCount, skippedCount });
}
