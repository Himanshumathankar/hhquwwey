import { prisma } from "@/lib/prisma";
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_CATEGORIES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_DEFINITIONS,
} from "@/lib/constants";

let bootstrapped = false;

export async function ensureSystemBootstrap() {
  if (bootstrapped) return;
  try {
    const [roleCount, catCount, deptCount, settingCount] = await Promise.all([
      prisma.role.count(),
      prisma.ticketCategory.count(),
      prisma.department.count(),
      prisma.applicationSetting.count(),
    ]);
    if (roleCount > 0 && catCount > 0 && deptCount > 0 && settingCount > 0) {
      bootstrapped = true;
      return;
    }

    // 1. Seed permissions in batch
    await prisma.permission.createMany({
      data: PERMISSION_DEFINITIONS,
      skipDuplicates: true,
    });

    const allPerms = await prisma.permission.findMany();
    const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

    // 2. Seed roles & role-permissions in batch
    const rolesMeta = [
      { slug: "super-admin", name: "Super Admin", description: "Complete system access", isSystem: true },
      { slug: "support-manager", name: "Support Manager", description: "Manage tickets, priorities, categories, and team performance", isSystem: true },
      { slug: "support-agent", name: "Support Agent", description: "Claim and respond to tickets", isSystem: true },
      { slug: "read-only-viewer", name: "Read-Only Viewer", description: "View tickets and reports without modifying data", isSystem: true },
    ];

    await prisma.role.createMany({
      data: rolesMeta,
      skipDuplicates: true,
    });

    const allRoles = await prisma.role.findMany();
    const rolePermRows: Array<{ roleId: string; permissionId: string }> = [];
    for (const role of allRoles) {
      const keys = DEFAULT_ROLE_PERMISSIONS[role.slug] || [];
      for (const k of keys) {
        const permissionId = permByKey.get(k);
        if (permissionId) {
          rolePermRows.push({ roleId: role.id, permissionId });
        }
      }
    }
    if (rolePermRows.length > 0) {
      await prisma.rolePermission.createMany({
        data: rolePermRows,
        skipDuplicates: true,
      });
    }

    // 3. Seed departments in batch
    await prisma.department.createMany({
      data: DEFAULT_DEPARTMENTS.map((d) => ({
        slug: d.slug,
        name: d.name,
        description: d.description,
      })),
      skipDuplicates: true,
    });

    const allDepts = await prisma.department.findMany();
    const deptBySlug = new Map(allDepts.map((d) => [d.slug, d.id]));

    // 4. Seed categories in batch
    await prisma.ticketCategory.createMany({
      data: DEFAULT_CATEGORIES.map((c) => ({
        slug: c.slug,
        name: c.name,
        sortOrder: c.sortOrder,
        defaultDepartmentId: deptBySlug.get(c.departmentSlug) ?? null,
      })),
      skipDuplicates: true,
    });

    // 5. Seed default settings in batch
    await prisma.applicationSetting.createMany({
      data: Object.entries(DEFAULT_APP_SETTINGS).map(([key, value]) => ({
        key,
        value: value as never,
      })),
      skipDuplicates: true,
    });

    bootstrapped = true;
  } catch (err) {
    console.error("Bootstrap error:", err);
  }
}
