import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  describeDbError,
  ensureSchema,
  getDb,
  isMissingRelationError,
} from "@/db";
import type { AttemptStatus } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import type {
  AttemptSummary,
  CandidateRow,
  CandidatesApiResponse,
  CandidatesSummaryStats,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface JoinedAttemptRow {
  [key: string]: unknown;
  register_number: string;
  name: string;
  attempt_id: number | null;
  pin_used: string | null;
  status: AttemptStatus | null;
  score: number | null;
  total_marks: number | null;
  started_at: string | Date | null;
  finished_at: string | Date | null;
  last_heartbeat: string | Date | null;
  attempt_number: number | null;
  currently_working: boolean | null;
  elapsed_seconds: number | null;
}

function toIso(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

async function queryCandidates(db: ReturnType<typeof getDb>) {
  return db.execute<JoinedAttemptRow>(sql`
    SELECT
      c.register_number,
      c.name,
      a.id AS attempt_id,
      a.pin_used,
      a.status,
      a.score,
      a.total_marks,
      a.started_at,
      a.finished_at,
      a.last_heartbeat,
      a.attempt_number,
      (a.status = 'in_progress' AND a.last_heartbeat > NOW() - INTERVAL '30 seconds') AS currently_working,
      GREATEST(
        0,
        EXTRACT(EPOCH FROM (COALESCE(a.finished_at, NOW()) - a.started_at))::int
      ) AS elapsed_seconds
    FROM candidates c
    LEFT JOIN attempts a ON a.register_number = c.register_number
    ORDER BY a.started_at DESC NULLS LAST, a.id DESC NULLS LAST
  `);
}

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.POSTGRES_URL && !process.env.DATABASE_URL) {
    return NextResponse.json(
      {
        error:
          "Database is not configured yet. Add POSTGRES_URL (Neon / Vercel Postgres) to .env.local, run `npm run db:push`, and restart the server.",
      },
      { status: 503 }
    );
  }

  try {
    const db = getDb();

    let result;
    try {
      result = await queryCandidates(db);
    } catch (err) {
      if (isMissingRelationError(err)) {
        await ensureSchema(db);
        result = await queryCandidates(db);
      } else {
        throw err;
      }
    }

    const grouped = new Map<string, CandidateRow>();
    let totalAttempts = 0;

    for (const row of result.rows) {
      let candidate = grouped.get(row.register_number);
      if (!candidate) {
        candidate = {
          registerNumber: row.register_number,
          name: row.name,
          attemptCount: 0,
          bestScore: null,
          latestScore: null,
          latestTotalMarks: null,
          currentStatus: "not_started",
          currentlyWorking: false,
          startedAt: null,
          finishedAt: null,
          lastHeartbeat: null,
          elapsedSeconds: null,
          attempts: [],
        };
        grouped.set(row.register_number, candidate);
      }

      if (row.attempt_id !== null && row.status !== null) {
        totalAttempts += 1;
        const attempt: AttemptSummary = {
          id: Number(row.attempt_id),
          attemptNumber: Number(
            row.attempt_number ?? candidate.attempts.length + 1
          ),
          pinUsed: row.pin_used,
          status: row.status,
          currentlyWorking: Boolean(row.currently_working),
          score: row.score === null ? null : Number(row.score),
          totalMarks: row.total_marks === null ? null : Number(row.total_marks),
          startedAt: toIso(row.started_at) ?? new Date().toISOString(),
          finishedAt: toIso(row.finished_at),
          lastHeartbeat: toIso(row.last_heartbeat) ?? new Date().toISOString(),
          elapsedSeconds: Number(row.elapsed_seconds ?? 0),
        };

        candidate.attempts.push(attempt);
        candidate.attemptCount += 1;

        if (attempt.score !== null) {
          candidate.bestScore =
            candidate.bestScore === null
              ? attempt.score
              : Math.max(candidate.bestScore, attempt.score);
        }

        // First attempt encountered per candidate is the latest because SQL orders DESC
        if (candidate.attempts.length === 1) {
          candidate.currentStatus = attempt.status;
          candidate.currentlyWorking = attempt.currentlyWorking;
          candidate.latestScore = attempt.score;
          candidate.latestTotalMarks = attempt.totalMarks;
          candidate.startedAt = attempt.startedAt;
          candidate.finishedAt = attempt.finishedAt;
          candidate.lastHeartbeat = attempt.lastHeartbeat;
          candidate.elapsedSeconds = attempt.elapsedSeconds;
        }
      }
    }

    const candidateList = Array.from(grouped.values()).sort((a, b) => {
      // Float actively working candidates to the top, then sort by most recent start time
      if (a.currentlyWorking !== b.currentlyWorking) {
        return a.currentlyWorking ? -1 : 1;
      }
      const timeA = a.startedAt ? new Date(a.startedAt).getTime() : 0;
      const timeB = b.startedAt ? new Date(b.startedAt).getTime() : 0;
      return timeB - timeA;
    });

    const stats: CandidatesSummaryStats = {
      totalCandidates: candidateList.length,
      currentlyWorking: 0,
      staleInProgress: 0,
      finished: 0,
      violation: 0,
      timedOut: 0,
      totalAttempts,
    };

    for (const c of candidateList) {
      if (c.currentlyWorking) {
        stats.currentlyWorking += 1;
      } else if (c.currentStatus === "in_progress") {
        stats.staleInProgress += 1;
      } else if (c.currentStatus === "finished") {
        stats.finished += 1;
      } else if (c.currentStatus === "violation") {
        stats.violation += 1;
      } else if (c.currentStatus === "timed_out") {
        stats.timedOut += 1;
      }
    }

    const payload: CandidatesApiResponse = {
      candidates: candidateList,
      stats,
      serverTime: new Date().toISOString(),
    };

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/admin/candidates error:", err);
    return NextResponse.json(
      { error: `Database error: ${describeDbError(err)}` },
      { status: 500 }
    );
  }
}
