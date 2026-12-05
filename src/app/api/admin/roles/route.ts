import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function GET() {
  const guard = await requireAdmin();
  if (guard.errorResponse) return guard.errorResponse;

  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      orderBy: { name: "asc" },
      include: {
        rolePermissions: { select: { permissionId: true } },
        _count: { select: { adminUsers: true } },
      },
    }),
    prisma.permission.findMany({
      orderBy: [{ groupName: "asc" }, { name: "asc" }],
    }),
  ]);

  return NextResponse.json({
    roles: roles.map((r) => ({
      ...r,
      permissionIds: r.rolePermissions.map((rp) => rp.permissionId),
    })),
    permissions,
  });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.ROLES_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const body = (await request.json().catch(() => ({}))) as {
    roleId?: string;
    permissionIds?: string[];
  };
  if (!body.roleId || !Array.isArray(body.permissionIds)) {
    return NextResponse.json({ error: "roleId and permissionIds are required" }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId: body.roleId! } });
    if (body.permissionIds!.length > 0) {
      await tx.rolePermission.createMany({
        data: body.permissionIds!.map((permissionId) => ({
          roleId: body.roleId!,
          permissionId,
        })),
      });
    }
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "ROLE_PERMISSIONS_UPDATED",
    entityType: "role",
    entityId: body.roleId,
    metadata: { permissionCount: body.permissionIds.length },
  });

  return NextResponse.json({ success: true });
}
