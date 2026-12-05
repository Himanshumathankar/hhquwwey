import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { hashPassword } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(PERMISSIONS.USERS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;
  const { id } = await context.params;

  const existing = await prisma.adminUser.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Admin user not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    fullName?: string;
    roleId?: string;
    isActive?: boolean;
    password?: string;
    departmentIds?: string[];
  };

  if (id === admin.id && body.isActive === false) {
    return NextResponse.json({ error: "You cannot deactivate your own account." }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (body.fullName?.trim()) data.fullName = body.fullName.trim();
  if (body.roleId) data.roleId = body.roleId;
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;
  if (body.password && body.password.length >= 8) {
    data.passwordHash = await hashPassword(body.password);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.adminUser.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        role: { select: { id: true, slug: true, name: true } },
      },
    });

    if (Array.isArray(body.departmentIds)) {
      await tx.departmentMember.deleteMany({ where: { adminUserId: id } });
      if (body.departmentIds.length > 0) {
        await tx.departmentMember.createMany({
          data: body.departmentIds.map((departmentId) => ({ adminUserId: id, departmentId })),
        });
      }
    }

    if (body.isActive === false) {
      await tx.adminSession.deleteMany({ where: { adminUserId: id } });
    }

    return user;
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "ADMIN_USER_UPDATED",
    entityType: "admin_user",
    entityId: id,
    metadata: { isActive: body.isActive, roleId: body.roleId },
  });

  return NextResponse.json({ user: updated });
}
