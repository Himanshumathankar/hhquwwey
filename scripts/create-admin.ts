import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/crypto";
import { ensureSystemBootstrap } from "../src/lib/services/bootstrap-service";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main() {
  console.log("Connecting to database & bootstrapping system roles/categories...");
  await ensureSystemBootstrap();
  console.log("Bootstrap ready. Processing admin account...");

  const email = (getArg("--email") || process.env.ADMIN_BOOTSTRAP_EMAIL || "").trim().toLowerCase();
  const fullName = (getArg("--name") || process.env.ADMIN_BOOTSTRAP_NAME || "HealthHack Admin").trim();
  const password = getArg("--password") || process.env.ADMIN_BOOTSTRAP_PASSWORD || "";
  const roleSlug = (getArg("--role") || "super-admin").trim();

  if (!email || !password) {
    console.error(
      "Usage: npx tsx scripts/create-admin.ts --email admin@healthhack.org --name \"Admin Name\" --password \"StrongPass123!\" [--role super-admin]"
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const role = await prisma.role.findUnique({ where: { slug: roleSlug } });
  if (!role) {
    console.error(`Role '${roleSlug}' not found. Available: super-admin, support-manager, support-agent, read-only-viewer`);
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const existing = await prisma.adminUser.findUnique({ where: { email } });

  if (existing) {
    await prisma.adminUser.update({
      where: { id: existing.id },
      data: { fullName, passwordHash, roleId: role.id, isActive: true },
    });
    console.log(`Updated existing admin user: ${email} (${role.name})`);
  } else {
    await prisma.adminUser.create({
      data: { email, fullName, passwordHash, roleId: role.id, isActive: true },
    });
    console.log(`Created admin user: ${email} (${role.name})`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
