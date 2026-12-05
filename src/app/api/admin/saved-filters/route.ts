import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const filters = await prisma.savedFilter.findMany({
    where: { adminUserId: guard.admin.id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ filters });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    filters?: Record<string, unknown>;
  };

  if (!body.name?.trim() || !body.filters) {
    return NextResponse.json({ error: "Name and filters are required" }, { status: 400 });
  }

  const saved = await prisma.savedFilter.create({
    data: {
      adminUserId: guard.admin.id,
      name: body.name.trim(),
      filters: body.filters as never,
    },
  });

  return NextResponse.json({ filter: saved }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Filter ID required" }, { status: 400 });

  await prisma.savedFilter.deleteMany({
    where: { id, adminUserId: guard.admin.id },
  });

  return NextResponse.json({ success: true });
}
