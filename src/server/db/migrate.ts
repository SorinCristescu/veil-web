import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./client";

// Tests run DB-touching files serially (vitest `fileParallelism: false`), so there is
// no concurrent-apply race here and no need for an advisory lock (which deadlocked under
// the pool when many workers contended for it). Keep this a plain, idempotent migrate.
export async function runMigrations(): Promise<void> {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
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
