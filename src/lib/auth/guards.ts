import { NextResponse } from "next/server";
import { AuthenticatedAdmin, getAdminSession, hasPermission } from "./admin";
import { PermissionKey } from "@/lib/constants";

export async function requireAdmin(
  requiredPermission?: PermissionKey
): Promise<{ admin: AuthenticatedAdmin; errorResponse?: never } | { admin?: never; errorResponse: NextResponse }> {
  const admin = await getAdminSession();
  if (!admin) {
    return {
      errorResponse: NextResponse.json({ error: "Admin authentication required" }, { status: 401 }),
    };
  }
  if (requiredPermission && !hasPermission(admin, requiredPermission)) {
    return {
      errorResponse: NextResponse.json(
        { error: "Insufficient permissions for this action" },
        { status: 403 }
      ),
    };
  }
  return { admin };
}
