import { eq } from "drizzle-orm";
import { db, pool } from "./client";
import { cities } from "./schema";

/**
 * Seeds a starter city (București) so the New-Game brief has a selectable city.
 * Idempotent — safe to re-run. Run with:
 *   npx tsx --env-file=.env src/server/db/seed-cities.ts
 */
const SEED = [
  { name: "București", country: "RO", enabled: true },
  { name: "Iași", country: "RO", enabled: true },
];

export async function seedCities(): Promise<void> {
  for (const c of SEED) {
    const [existing] = await db.select({ id: cities.id }).from(cities).where(eq(cities.name, c.name));
    if (existing) {
      console.log(`city "${c.name}" already exists (${existing.id})`);
      continue;
    }
    const [row] = await db.insert(cities).values(c).returning({ id: cities.id });
    console.log(`seeded city "${c.name}" (${row.id})`);
  }
}

if (process.argv[1] && process.argv[1].endsWith("seed-cities.ts")) {
  seedCities()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
