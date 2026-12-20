import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

type DbInstance = ReturnType<typeof drizzle<typeof schema>>;

let cachedDb: DbInstance | null = null;

export function getDatabaseUrl(): string {
  const url = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Missing database connection string. Set POSTGRES_URL (Vercel Postgres) or DATABASE_URL."
    );
  }
  return url;
}

/**
 * Lazily initializes the Neon HTTP Drizzle client so `next build` succeeds
 * even before POSTGRES_URL is configured in the environment.
 */
export function getDb(): DbInstance {
  if (!cachedDb) {
    const sql = neon(getDatabaseUrl());
    cachedDb = drizzle(sql, { schema });
  }
  return cachedDb;
}
