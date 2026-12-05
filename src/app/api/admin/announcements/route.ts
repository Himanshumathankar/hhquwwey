import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const announcements = await prisma.announcement.findMany({
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      createdBy: { select: { fullName: true } },
      _count: { select: { reads: true } },
    },
  });

  return NextResponse.json({ announcements });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  if (admin.role.slug === "read-only-viewer") {
    return NextResponse.json({ error: "Read-only viewers cannot create announcements" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    body?: string;
    isPinned?: boolean;
    isPublished?: boolean;
  };

  if (!body.title?.trim() || !body.body?.trim()) {
    return NextResponse.json({ error: "Title and message body are required" }, { status: 400 });
  }

  const created = await prisma.announcement.create({
    data: {
      title: body.title.trim(),
      body: body.body.trim(),
      isPinned: Boolean(body.isPinned),
      isPublished: body.isPublished ?? true,
      createdById: admin.id,
    },
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "ANNOUNCEMENT_CREATED",
    entityType: "announcement",
    entityId: created.id,
    newValue: created.title,
  });

  return NextResponse.json({ announcement: created }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  if (admin.role.slug === "read-only-viewer") {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    isPublished?: boolean;
    isPinned?: boolean;
  };
  if (!body.id) return NextResponse.json({ error: "Announcement ID required" }, { status: 400 });

  const updated = await prisma.announcement.update({
    where: { id: body.id },
    data: {
      ...(typeof body.isPublished === "boolean" ? { isPublished: body.isPublished } : {}),
      ...(typeof body.isPinned === "boolean" ? { isPinned: body.isPinned } : {}),
    },
  });

  return NextResponse.json({ announcement: updated });
}

export async function DELETE(request: NextRequest) {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  if (admin.role.slug === "read-only-viewer") {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Announcement ID required" }, { status: 400 });

  await prisma.announcement.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
