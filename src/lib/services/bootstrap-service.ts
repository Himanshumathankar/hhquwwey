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
    const roleCount = await prisma.role.count();
    if (roleCount > 0) {
      bootstrapped = true;
      return;
    }

    // 1. Seed permissions
    for (const perm of PERMISSION_DEFINITIONS) {
      await prisma.permission.upsert({
        where: { key: perm.key },
        update: { name: perm.name, groupName: perm.groupName, description: perm.description },
        create: perm,
      });
    }

    const allPerms = await prisma.permission.findMany();
    const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

    // 2. Seed roles
    const rolesMeta = [
      { slug: "super-admin", name: "Super Admin", description: "Complete system access", isSystem: true },
      { slug: "support-manager", name: "Support Manager", description: "Manage tickets, priorities, categories, and team performance", isSystem: true },
      { slug: "support-agent", name: "Support Agent", description: "Claim and respond to tickets", isSystem: true },
      { slug: "read-only-viewer", name: "Read-Only Viewer", description: "View tickets and reports without modifying data", isSystem: true },
    ];

    for (const r of rolesMeta) {
      const role = await prisma.role.upsert({
        where: { slug: r.slug },
        update: { name: r.name, description: r.description },
        create: r,
      });

      const keys = DEFAULT_ROLE_PERMISSIONS[r.slug] || [];
      for (const k of keys) {
        const permId = permByKey.get(k);
        if (permId) {
          await prisma.rolePermission.upsert({
            where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
            update: {},
            create: { roleId: role.id, permissionId: permId },
          });
        }
      }
    }

    // 3. Seed departments
    const deptBySlug = new Map<string, string>();
    for (const d of DEFAULT_DEPARTMENTS) {
      const dept = await prisma.department.upsert({
        where: { slug: d.slug },
        update: { name: d.name, description: d.description },
        create: d,
      });
      deptBySlug.set(d.slug, dept.id);
    }

    // 4. Seed categories
    for (const c of DEFAULT_CATEGORIES) {
      await prisma.ticketCategory.upsert({
        where: { slug: c.slug },
        update: {
          name: c.name,
          sortOrder: c.sortOrder,
          defaultDepartmentId: deptBySlug.get(c.departmentSlug) ?? null,
        },
        create: {
          slug: c.slug,
          name: c.name,
          sortOrder: c.sortOrder,
          defaultDepartmentId: deptBySlug.get(c.departmentSlug) ?? null,
        },
      });
    }

    // 5. Seed default settings
    for (const [key, value] of Object.entries(DEFAULT_APP_SETTINGS)) {
      await prisma.applicationSetting.upsert({
        where: { key },
        update: {},
        create: { key, value: value as never },
      });
    }

    // 6. Seed default FAQs if none exist
    const faqCount = await prisma.faq.count();
    if (faqCount === 0) {
      const regCat = await prisma.ticketCategory.findUnique({ where: { slug: "registration" } });
      const revCat = await prisma.ticketCategory.findUnique({ where: { slug: "review-rescheduling" } });
      const genCat = await prisma.ticketCategory.findUnique({ where: { slug: "general-hackathon-queries" } });

      await prisma.faq.createMany({
        data: [
          {
            categoryId: genCat?.id ?? null,
            question: "Will I receive email notifications when the support team replies?",
            answer:
              "No. HealthHack 2027 does not send email, SMS, or WhatsApp notifications. Please save your Ticket ID and Recovery Key, and revisit this Support Centre after at least 3 hours to view responses.",
            sortOrder: 1,
            isPublished: true,
          },
          {
            categoryId: genCat?.id ?? null,
            question: "What does 'Unverified' status mean on my Team ID or email?",
            answer:
              "All self-reported Team IDs and email addresses start as Unverified. This does not mean your details are wrong — it only means the organising committee has not manually cross-checked them yet. You can still submit and track tickets normally.",
            sortOrder: 2,
            isPublished: true,
          },
          {
            categoryId: regCat?.id ?? null,
            question: "I don't have a Team ID yet. Can I still raise a support query?",
            answer:
              "Yes! Choose 'No, I don't have a Team ID' on the landing page, enter the email address you used (or intend to use) for registration along with your proposed team name, and you can submit a ticket immediately.",
            sortOrder: 3,
            isPublished: true,
          },
          {
            categoryId: revCat?.id ?? null,
            question: "How do I request a project review slot reschedule?",
            answer:
              "Select the 'Review Rescheduling' category when creating a ticket, mention your current slot, preferred window, and reason. Allow at least 3 hours for the Review & Evaluation Team to respond.",
            sortOrder: 4,
            isPublished: true,
          },
        ],
      });
    }

    bootstrapped = true;
  } catch (err) {
    console.error("Bootstrap error:", err);
  }
}
