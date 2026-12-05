import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/guards";
import { PERMISSIONS } from "@/lib/constants";
import { getAppSettings, updateAppSettings } from "@/lib/settings";
import { recordAuditLog } from "@/lib/services/audit-service";

export async function GET() {
  const guard = await requireAdmin(PERMISSIONS.SETTINGS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;

  const settings = await getAppSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdmin(PERMISSIONS.SETTINGS_MANAGE);
  if (guard.errorResponse) return guard.errorResponse;
  const { admin } = guard;

  const body = await request.json().catch(() => ({}));
  const updated = await updateAppSettings(body);

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "APPLICATION_SETTINGS_UPDATED",
    entityType: "settings",
    metadata: body,
  });

  return NextResponse.json({ settings: updated });
}
