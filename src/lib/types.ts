import type { AttemptStatus } from "@/db/schema";

export interface AttemptSummary {
  id: number;
  attemptNumber: number;
  pinUsed: string | null;
  status: AttemptStatus;
  currentlyWorking: boolean;
  score: number | null;
  totalMarks: number | null;
  startedAt: string;
  finishedAt: string | null;
  lastHeartbeat: string;
  elapsedSeconds: number;
}

export interface CandidateRow {
  registerNumber: string;
  name: string;
  attemptCount: number;
  bestScore: number | null;
  latestScore: number | null;
  latestTotalMarks: number | null;
  currentStatus: AttemptStatus | "not_started";
  currentlyWorking: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  lastHeartbeat: string | null;
  elapsedSeconds: number | null;
  attempts: AttemptSummary[];
}

export interface CandidatesSummaryStats {
  totalCandidates: number;
  currentlyWorking: number;
  staleInProgress: number;
  finished: number;
  violation: number;
  timedOut: number;
  totalAttempts: number;
}

export interface CandidatesApiResponse {
  candidates: CandidateRow[];
  stats: CandidatesSummaryStats;
  serverTime: string;
}
