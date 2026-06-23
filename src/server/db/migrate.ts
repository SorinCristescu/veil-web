import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./client";

const MIGRATION_LOCK_KEY = 727274; // arbitrary, stable app-wide key for the migration lock

export async function runMigrations(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
    await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]);
    client.release();
  }
}

// Allow `tsx src/server/db/migrate.ts` to run migrations directly.
if (process.argv[1] && process.argv[1].endsWith("migrate.ts")) {
  runMigrations()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
