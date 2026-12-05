import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { hasPermission } from "@/lib/auth/admin";
import { PERMISSIONS } from "@/lib/constants";
import { hashPassword } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/services/audit-service";
import { z } from "zod";

const createUserSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  roleId: z.string().min(1),
  departmentIds: z.array(z.string()).optional().default([]),
});

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const users = await prisma.adminUser.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      role: { select: { id: true, slug: true, name: true } },
      departmentMembers: {
        include: { department: { select: { id: true, name: true } } },
      },
      userPermissions: {
        include: { permission: { select: { id: true, key: true, name: true } } },
      },
    },
  });

  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.USERS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  if (admin.role.slug !== "super-admin" && !hasPermission(admin, PERMISSIONS.USERS_MANAGE)) {
    return NextResponse.json({ error: "Only Super Admins can create admin accounts." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid user details" },
      { status: 400 }
    );
  }

  const existing = await prisma.adminUser.findUnique({ where: { email: parsed.data.email } });
  if (existing) {
    return NextResponse.json({ error: "An admin account with this email already exists." }, { status: 409 });
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const created = await prisma.adminUser.create({
    data: {
      email: parsed.data.email,
      fullName: parsed.data.fullName,
      passwordHash,
      roleId: parsed.data.roleId,
      isActive: true,
      departmentMembers: {
        create: parsed.data.departmentIds.map((departmentId) => ({ departmentId })),
      },
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
      role: { select: { id: true, slug: true, name: true } },
    },
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "ADMIN_USER_CREATED",
    entityType: "admin_user",
    entityId: created.id,
    newValue: `${created.email} (${created.role.name})`,
  });

  return NextResponse.json({ user: created }, { status: 201 });
}
