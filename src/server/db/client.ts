import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { requireEnv } from "@/env";

// node-postgres works against local Docker Postgres (tests) and Neon's
// pooled endpoint (production) with a standard connection string.
//
// The pool/db are created lazily on first use so that importing this module
// (e.g. during `next build` page-data collection) never requires DATABASE_URL.
// Callers keep using `db` / `pool` exactly as before.
let realPool: Pool | undefined;
let realDb: ReturnType<typeof drizzle<typeof schema>> | undefined;

function getPool(): Pool {
  return (realPool ??= new Pool({ connectionString: requireEnv("DATABASE_URL") }));
}

function getDb() {
  return (realDb ??= drizzle(getPool(), { schema }));
}

function lazy<T extends object>(factory: () => T): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const target = factory() as Record<PropertyKey, unknown>;
      const value = target[prop];
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
}

export const pool = lazy<Pool>(getPool);
export const db = lazy(getDb);
