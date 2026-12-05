import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const categories = await prisma.ticketCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      defaultDepartment: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ categories });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.CATEGORIES_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    description?: string;
    defaultDepartmentId?: string | null;
  };
  if (!body.name?.trim()) {
    return NextResponse.json({ error: "Category name is required" }, { status: 400 });
  }

  const name = body.name.trim();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const category = await prisma.ticketCategory.create({
    data: {
      name,
      slug,
      description: body.description?.trim() || null,
      defaultDepartmentId: body.defaultDepartmentId || null,
    },
  });

  return NextResponse.json({ category }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.CATEGORIES_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    isActive?: boolean;
    defaultDepartmentId?: string | null;
  };
  if (!body.id) return NextResponse.json({ error: "Category ID required" }, { status: 400 });

  const updated = await prisma.ticketCategory.update({
    where: { id: body.id },
    data: {
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      ...(body.defaultDepartmentId !== undefined
        ? { defaultDepartmentId: body.defaultDepartmentId || null }
        : {}),
    },
  });

  return NextResponse.json({ category: updated });
}
