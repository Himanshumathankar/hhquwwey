import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminLoginSchema } from "@/lib/validation";
import { verifyPassword } from "@/lib/crypto";
import { createAdminSession, setAdminSessionCookie } from "@/lib/auth/admin";
import { checkMemoryRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/services/audit-service";
import { ensureSystemBootstrap } from "@/lib/services/bootstrap-service";

export async function POST(request: NextRequest) {
  await ensureSystemBootstrap();
  const ip = getClientIp(request.headers);

  const ipRate = checkMemoryRateLimit(`admin_login_ip:${ip}`, 20, 15 * 60 * 1000);
  if (!ipRate.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts from this IP. Please try again later." },
      { status: 429, headers: { "Retry-After": String(ipRate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid credentials" },
      { status: 400 }
    );
  }

  const { email, password, rememberMe } = parsed.data;

  // Check DB-backed failed login rate limit in last 15 minutes
  const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
  const recentFailures = await prisma.adminLoginAttempt.count({
    where: {
      email,
      success: false,
      createdAt: { gte: fifteenMinsAgo },
    },
  });

  if (recentFailures >= 10) {
    return NextResponse.json(
      { error: "Account temporarily rate-limited due to repeated failed attempts. Try again in 15 minutes." },
      { status: 429 }
    );
  }

  const admin = await prisma.adminUser.findUnique({
    where: { email },
    include: { role: true },
  });

  if (!admin || !(await verifyPassword(password, admin.passwordHash))) {
    await prisma.adminLoginAttempt.create({
      data: { email, ipAddress: ip, success: false },
    });
    return NextResponse.json({ error: "Invalid email address or password." }, { status: 401 });
  }

  if (!admin.isActive) {
    await prisma.adminLoginAttempt.create({
      data: { email, ipAddress: ip, success: false },
    });
    return NextResponse.json(
      { error: "This administrator account has been deactivated. Contact a Super Admin." },
      { status: 403 }
    );
  }

  await prisma.adminLoginAttempt.create({
    data: { email, ipAddress: ip, success: true },
  });

  const session = await createAdminSession(admin.id, rememberMe, {
    userAgent: request.headers.get("user-agent"),
    ipAddress: ip,
  });
  await setAdminSessionCookie(session.rawToken, session.expiresAt);

  await prisma.adminUser.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date() },
  });

  await recordAuditLog({
    adminUserId: admin.id,
    adminName: admin.fullName,
    action: "ADMIN_LOGIN",
    entityType: "admin_user",
    entityId: admin.id,
    ipAddress: ip,
  });

  return NextResponse.json({
    admin: {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      role: {
        id: admin.role.id,
        slug: admin.role.slug,
        name: admin.role.name,
      },
    },
  });
}
