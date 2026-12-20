import { neon } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

type DbInstance = ReturnType<typeof drizzle<typeof schema>>;

let cachedDb: DbInstance | null = null;
let schemaReadyPromise: Promise<void> | null = null;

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
    const sqlClient = neon(getDatabaseUrl());
    cachedDb = drizzle(sqlClient, { schema });
  }
  return cachedDb;
}

/**
 * Idempotently creates the `candidates` and `attempts` tables + indexes.
 * Useful on fresh deployments where the database exists before migrations run.
 */
export async function ensureSchema(db: DbInstance): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "candidates" (
          "id" serial PRIMARY KEY NOT NULL,
          "register_number" text NOT NULL UNIQUE,
          "name" text NOT NULL,
          "created_at" timestamp with time zone DEFAULT now() NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "attempts" (
          "id" serial PRIMARY KEY NOT NULL,
          "register_number" text NOT NULL REFERENCES "candidates"("register_number") ON DELETE CASCADE,
          "pin_used" text,
          "status" text DEFAULT 'in_progress' NOT NULL,
          "score" integer,
          "total_marks" integer,
          "started_at" timestamp with time zone DEFAULT now() NOT NULL,
          "finished_at" timestamp with time zone,
          "last_heartbeat" timestamp with time zone DEFAULT now() NOT NULL,
          "attempt_number" integer NOT NULL
        )
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "attempts_register_number_idx"
          ON "attempts" ("register_number")
      `);

      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "attempts_status_heartbeat_idx"
          ON "attempts" ("status", "last_heartbeat")
      `);
    })().catch((err) => {
      // Allow retrying on the next request if initialization failed transiently
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

export function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string; cause?: { code?: string; message?: string } };
  return (
    e.code === "42P01" ||
    e.cause?.code === "42P01" ||
    /relation ".*" does not exist/i.test(e.message ?? "") ||
    /relation ".*" does not exist/i.test(e.cause?.message ?? "")
  );
}

export function describeDbError(err: unknown): string {
  if (!err || typeof err !== "object") return "Unknown database error.";
  const e = err as { code?: string; message?: string; cause?: { code?: string; message?: string } };
  const code = e.code || e.cause?.code;
  const msg = e.cause?.message || e.message || "Database query failed.";
  return code ? `${msg} (code: ${code})` : msg;
}
