import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./client";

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
