import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { attempts } from "@/db/schema";
import { corsOptionsResponse, jsonWithCors } from "@/lib/cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const heartbeatSchema = z.object({
  attemptId: z.coerce.number().int().positive(),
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

  const parsed = heartbeatSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithCors({ error: "Invalid attemptId." }, 400);
  }

  const { attemptId } = parsed.data;

  try {
    const db = getDb();
    const updated = await db
      .update(attempts)
      .set({ lastHeartbeat: new Date() })
      .where(and(eq(attempts.id, attemptId), eq(attempts.status, "in_progress")))
      .returning({ id: attempts.id });

    return jsonWithCors({
      ok: true,
      updated: updated.length > 0,
    });
  } catch (err) {
    console.error("POST /api/attempt/heartbeat error:", err);
    return jsonWithCors(
      { error: "Database error while updating heartbeat." },
      500
    );
  }
}
