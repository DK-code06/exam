import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { corsOptionsResponse, jsonWithCors } from "@/lib/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const finishSchema = z.object({
  attemptId: z.coerce.number().int().positive(),
  score: z.coerce.number().int().min(0).max(1000),
  totalMarks: z.coerce.number().int().min(1).max(1000),
  status: z.enum(["finished", "violation", "timed_out"]),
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

  const parsed = finishSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithCors(
      { error: "Invalid request fields.", details: parsed.error.flatten() },
      400
    );
  }

  const { attemptId, score, totalMarks, status } = parsed.data;

  try {
    const db = getDb();
    const now = new Date();

    // Only transition an active attempt to a terminal state
    const updated = await db
      .update(attempts)
      .set({
        score,
        totalMarks,
        status,
        finishedAt: now,
        lastHeartbeat: now,
      })
      .where(and(eq(attempts.id, attemptId), eq(attempts.status, "in_progress")))
      .returning({ id: attempts.id, status: attempts.status });

    if (updated.length > 0) {
      return jsonWithCors({ ok: true, attemptId, status: updated[0].status });
    }

    // Check if it already exists (idempotent duplicate submit)
    const existing = await db
      .select({ id: attempts.id, status: attempts.status })
      .from(attempts)
      .where(eq(attempts.id, attemptId))
      .limit(1);

    if (existing.length === 0) {
      return jsonWithCors({ error: "Attempt not found." }, 404);
    }

    return jsonWithCors({
      ok: true,
      alreadyFinished: true,
      attemptId,
      status: existing[0].status,
    });
  } catch (err) {
    console.error("POST /api/attempt/finish error:", err);
    return jsonWithCors(
      { error: "Database error while finishing attempt." },
      500
    );
  }
}
