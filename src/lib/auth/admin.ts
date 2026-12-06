import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import { PermissionKey } from "@/lib/constants";

export const ADMIN_COOKIE_NAME = "hh_admin_session";
const ADMIN_SESSION_HOURS = 12;
const ADMIN_REMEMBER_DAYS = 7;

export interface AuthenticatedAdmin {
  sessionId: string;
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  role: {
    id: string;
    slug: string;
    name: string;
  };
  permissions: Set<string>;
  departmentIds: string[];
}

export async function createAdminSession(
  adminUserId: string,
  rememberMe: boolean,
  meta?: { userAgent?: string | null; ipAddress?: string | null }
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);
  const ttlMs = rememberMe
    ? ADMIN_REMEMBER_DAYS * 24 * 60 * 60 * 1000
    : ADMIN_SESSION_HOURS * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  await prisma.adminSession.create({
    data: {
      adminUserId,
      tokenHash,
      rememberMe,
      userAgent: meta?.userAgent?.slice(0, 255) || null,
      ipAddress: meta?.ipAddress || null,
      expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

export async function setAdminSessionCookie(rawToken: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearAdminSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);
}

export async function getAdminSession(): Promise<AuthenticatedAdmin | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash },
    include: {
      adminUser: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          userPermissions: {
            include: { permission: true },
          },
          departmentMembers: {
            select: { departmentId: true },
          },
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now() || !session.adminUser.isActive) {
    await prisma.adminSession.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  const permissions = new Set<string>();
  for (const rp of session.adminUser.role.rolePermissions) {
    permissions.add(rp.permission.key);
  }
  for (const up of session.adminUser.userPermissions) {
    if (up.allowed) {
      permissions.add(up.permission.key);
    } else {
      permissions.delete(up.permission.key);
    }
  }

  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
    prisma.adminSession
      .update({
        where: { id: session.id },
        data: { lastSeenAt: new Date() },
      })
      .catch(() => {});
  }

  return {
    sessionId: session.id,
    id: session.adminUser.id,
    email: session.adminUser.email,
    fullName: session.adminUser.fullName,
    isActive: session.adminUser.isActive,
    role: {
      id: session.adminUser.role.id,
      slug: session.adminUser.role.slug,
      name: session.adminUser.role.name,
    },
    permissions,
    departmentIds: session.adminUser.departmentMembers.map((dm) => dm.departmentId),
  };
}

export async function revokeCurrentAdminSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await prisma.adminSession.deleteMany({ where: { tokenHash } }).catch(() => {});
  }
  await clearAdminSessionCookie();
}

export function hasPermission(admin: AuthenticatedAdmin, permission: PermissionKey | string): boolean {
  return admin.permissions.has(permission);
}

export function hasAnyPermission(admin: AuthenticatedAdmin, perms: Array<PermissionKey | string>): boolean {
  return perms.some((p) => admin.permissions.has(p));
}
