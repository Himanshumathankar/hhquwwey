import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { createServer } from "pglite-server";

const PORT = Number(process.env.LOCAL_PG_PORT || 5433);
const DATA_DIR = path.resolve(process.cwd(), ".data/pglite");

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new PGlite(DATA_DIR);
  await db.waitReady;

  const migrationPath = path.resolve(process.cwd(), "prisma/migrations/0001_init/migration.sql");
  const check = await db.query<{ exists: boolean }>(
    `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'tickets') AS exists;`
  );
  if (!check.rows[0]?.exists && fs.existsSync(migrationPath)) {
    console.log("Applying initial PostgreSQL migration to local PGlite database...");
    const sql = fs.readFileSync(migrationPath, "utf8");
    await db.exec(sql);
    console.log("Initial migration applied.");
  }

  const m2Path = path.resolve(process.cwd(), "prisma/migrations/0002_participant_password/migration.sql");
  if (fs.existsSync(m2Path)) {
    await db.exec(fs.readFileSync(m2Path, "utf8"));
  }

  const m3Path = path.resolve(process.cwd(), "prisma/migrations/0003_announcements/migration.sql");
  if (fs.existsSync(m3Path)) {
    await db.exec(fs.readFileSync(m3Path, "utf8"));
  }

  const m4Path = path.resolve(process.cwd(), "prisma/migrations/0004_participant_temp_password/migration.sql");
  if (fs.existsSync(m4Path)) {
    await db.exec(fs.readFileSync(m4Path, "utf8"));
  }

  const m5Path = path.resolve(process.cwd(), "prisma/migrations/0005_participant_suspend/migration.sql");
  if (fs.existsSync(m5Path)) {
    await db.exec(fs.readFileSync(m5Path, "utf8"));
  }

  const m6Path = path.resolve(process.cwd(), "prisma/migrations/0006_ticket_sequence_native/migration.sql");
  if (fs.existsSync(m6Path)) {
    await db.exec(fs.readFileSync(m6Path, "utf8"));
  }

  const server = createServer(db);
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Local PostgreSQL (PGlite) server listening on 127.0.0.1:${PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start local PGlite server:", err);
  process.exit(1);
});
