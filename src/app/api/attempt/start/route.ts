import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { candidates } from "@/db/schema";
import { corsOptionsResponse, jsonWithCors } from "@/lib/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const startSchema = z.object({
  registerNumber: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(120),
  pin: z.string().trim().max(32).optional().default(""),
});

export function OPTIONS() {
  return corsOptionsResponse();
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonWithCors({ error: "Invalid JSON payload." }, 400);
  }

  const parsed = startSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithCors(
      { error: "Invalid request fields.", details: parsed.error.flatten() },
      400
    );
  }

  const { registerNumber, name, pin } = parsed.data;
  const normalizedPin = pin ? pin.toUpperCase().replace(/[^A-Z0-9]/g, "") : null;

  try {
    const db = getDb();

    // Create candidate if new, or refresh name if the same register number retries
    await db
      .insert(candidates)
      .values({ registerNumber, name })
      .onConflictDoUpdate({
        target: candidates.registerNumber,
        set: { name },
      });

    // Atomically compute next attempt_number and insert attempt
    const result = await db.execute<{ id: number; attempt_number: number }>(sql`
      INSERT INTO attempts (
        register_number,
        pin_used,
        status,
        started_at,
        last_heartbeat,
        attempt_number
      )
      SELECT
        ${registerNumber},
        ${normalizedPin},
        'in_progress',
        NOW(),
        NOW(),
        COALESCE(MAX(attempt_number), 0) + 1
      FROM attempts
      WHERE register_number = ${registerNumber}
      RETURNING id, attempt_number
    `);

    const row = result.rows[0];
    if (!row) {
      return jsonWithCors({ error: "Failed to create attempt." }, 500);
    }

    return jsonWithCors({
      attemptId: Number(row.id),
      attemptNumber: Number(row.attempt_number),
    });
  } catch (err) {
    console.error("POST /api/attempt/start error:", err);
    return jsonWithCors({ error: "Database error while starting attempt." }, 500);
  }
}
