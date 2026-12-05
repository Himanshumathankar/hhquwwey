import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const departments = await prisma.department.findMany({
    orderBy: { name: "asc" },
    include: {
      members: {
        include: { adminUser: { select: { id: true, fullName: true, email: true } } },
      },
      _count: { select: { tickets: true } },
    },
  });

  return NextResponse.json({ departments });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.DEPARTMENTS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    description?: string;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: "Department name is required" }, { status: 400 });
  }

  const name = body.name.trim();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const created = await prisma.department.create({
    data: {
      name,
      slug,
      description: body.description?.trim() || null,
    },
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "DEPARTMENT_CREATED",
    entityType: "department",
    entityId: created.id,
    newValue: created.name,
  });

  return NextResponse.json({ department: created }, { status: 201 });
}
