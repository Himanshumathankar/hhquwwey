import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { teamIdCodeSchema } from "@/lib/validation";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkMemoryRateLimit(`team_id_check:${ip}`, 40, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = teamIdCodeSchema.safeParse((body as { teamIdCode?: unknown })?.teamIdCode);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid Team ID" },
      { status: 400 }
    );
  }

  const existing = await prisma.participant.findUnique({
    where: { teamIdCode: parsed.data },
    select: { id: true, passwordHash: true, isSuspended: true },
  });

  if (existing?.isSuspended) {
    return NextResponse.json(
      {
        suspended: true,
        error: "This Team ID is suspended. Please contact the coordinators.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({
    teamIdCode: parsed.data,
    exists: Boolean(existing),
    hasPassword: Boolean(existing?.passwordHash),
  });
}
