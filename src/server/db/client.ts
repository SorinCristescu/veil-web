import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { requireEnv } from "@/env";

// node-postgres works against local Docker Postgres (tests) and Neon's
// pooled endpoint (production) with a standard connection string.
export const pool = new Pool({ connectionString: requireEnv("DATABASE_URL") });
export const db = drizzle(pool, { schema });
