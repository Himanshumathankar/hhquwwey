import { NextResponse } from "next/server";
import { getAdminSession, revokeCurrentAdminSession } from "@/lib/auth/admin";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function POST() {
  const admin = await getAdminSession();
  if (admin) {
    await recordAuditLog({
      adminUserId: admin.id,
      adminName: admin.fullName,
      action: "ADMIN_LOGOUT",
      entityType: "admin_user",
      entityId: admin.id,
    }).catch(() => {});
  }
  await revokeCurrentAdminSession();
  return NextResponse.json({ success: true });
}
