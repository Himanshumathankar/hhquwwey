import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { ensureSystemBootstrap } from "../src/lib/services/bootstrap-service";

async function main() {
  await ensureSystemBootstrap();
  console.log("System bootstrap complete (roles, permissions, departments, categories, settings).");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
