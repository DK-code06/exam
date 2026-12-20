"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  TimerOff,
  Users,
} from "lucide-react";
import type { AttemptStatus } from "@/db/schema";
import type { CandidatesApiResponse, CandidateRow } from "@/lib/types";

type FilterKey = "all" | "working" | "finished" | "violation" | "timed_out";

class UnauthorizedError extends Error {
  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedError";
  }
}

async function fetchCandidates(url: string): Promise<CandidatesApiResponse> {
  const res = await fetch(url, { cache: "no-store" });
  if (res.status === 401) {
    throw new UnauthorizedError();
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || totalSeconds < 0) {
    return "—";
  }
  const s = Math.floor(totalSeconds);
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatRelative(iso: string | null, serverTimeIso?: string): string {
  if (!iso) return "—";
  const now = serverTimeIso ? new Date(serverTimeIso).getTime() : Date.now();
  const then = new Date(iso).getTime();
  const diffSec = Math.max(0, Math.round((now - then) / 1000));
  if (diffSec < 5) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function StatusBadge({
  status,
  currentlyWorking,
}: {
  status: AttemptStatus | "not_started";
  currentlyWorking: boolean;
}) {
  if (status === "in_progress" && currentlyWorking) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
        Working
      </span>
    );
  }
  if (status === "in_progress") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-500/40 bg-slate-500/15 px-2.5 py-1 text-xs font-semibold text-slate-300">
        <Clock className="h-3 w-3 text-slate-400" />
        Inactive
      </span>
    );
  }
  if (status === "finished") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-300">
        <CheckCircle2 className="h-3 w-3" />
        Finished
      </span>
    );
  }
  if (status === "violation") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300">
        <ShieldAlert className="h-3 w-3" />
        Violation
      </span>
    );
  }
  if (status === "timed_out") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300">
        <TimerOff className="h-3 w-3" />
        Timed out
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-slate-400">
      Not started
    </span>
  );
}

export function AdminDashboard({
  initialAuthenticated,
}: {
  initialAuthenticated: boolean;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [expandedRegs, setExpandedRegs] = useState<Record<string, boolean>>({});

  const { data, error, isLoading, isValidating, mutate } =
    useSWR<CandidatesApiResponse>(
      authenticated ? "/api/admin/candidates" : null,
      fetchCandidates,
      {
        refreshInterval: 5000,
        revalidateOnFocus: true,
        onError: (err) => {
          if (err instanceof UnauthorizedError) {
            setAuthenticated(false);
          }
        },
      }
    );

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setLoginError(body.error || "Sign-in failed.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
      await mutate();
    } catch {
      setLoginError("Network error. Please try again.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      setAuthenticated(false);
      await mutate(undefined, { revalidate: false });
    }
  }

  function toggleExpand(registerNumber: string) {
    setExpandedRegs((prev) => ({
      ...prev,
      [registerNumber]: !prev[registerNumber],
    }));
  }

  const filteredCandidates = useMemo<CandidateRow[]>(() => {
    const list = data?.candidates ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((c) => {
      if (filter === "working" && !c.currentlyWorking) return false;
      if (filter === "finished" && c.currentStatus !== "finished") return false;
      if (filter === "violation" && c.currentStatus !== "violation") return false;
      if (filter === "timed_out" && c.currentStatus !== "timed_out") return false;
      if (q) {
        const matchReg = c.registerNumber.toLowerCase().includes(q);
        const matchName = c.name.toLowerCase().includes(q);
        if (!matchReg && !matchName) return false;
      }
      return true;
    });
  }, [data, filter, search]);

  function handleExportCsv() {
    const rows = data?.candidates ?? [];
    if (rows.length === 0) return;
    const header = [
      "Register Number",
      "Name",
      "Current Status",
      "Currently Working",
      "Latest Score",
      "Total Marks",
      "Best Score",
      "Attempts",
      "Started At",
      "Finished At",
      "Elapsed (sec)",
    ];
    const lines = [
      header.map(csvEscape).join(","),
      ...rows.map((c) =>
        [
          c.registerNumber,
          c.name,
          c.currentStatus,
          c.currentlyWorking ? "yes" : "no",
          c.latestScore ?? "",
          c.latestTotalMarks ?? "",
          c.bestScore ?? "",
          c.attemptCount,
          c.startedAt ?? "",
          c.finishedAt ?? "",
          c.elapsedSeconds ?? "",
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `exam-candidates-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!authenticated) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
        <div className="glass-strong rounded-2xl p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 text-[#0a0b1a]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold">Admin Sign In</h1>
              <p className="text-xs text-slate-400">
                Infosys Aptitude Test Monitor
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Admin Password
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter ADMIN_PASSWORD"
                className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-violet-400 focus:bg-white/[0.08]"
              />
            </div>

            {loginError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn || !password}
              className="w-full rounded-xl bg-gradient-to-r from-violet-500 to-blue-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-violet-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loggingIn ? "Signing in..." : "Sign in to Dashboard"}
            </button>
          </form>

          <div className="mt-6 text-center">
            <Link
              href="/"
              className="text-xs text-slate-400 transition hover:text-cyan-300"
            >
              ← Back to Exam Portal
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const stats = data?.stats;

  return (
    <div className="min-h-screen pb-16">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0a0b1a]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 font-display text-sm font-extrabold text-[#0a0b1a]"
            >
              IA
            </Link>
            <div>
              <h1 className="font-display text-lg font-bold leading-tight">
                Exam Admin Dashboard
              </h1>
              <p className="text-xs text-slate-400">
                Infosys Aptitude Test · Live Candidate Monitor
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              Live · 5s
              {data?.serverTime && (
                <span className="hidden text-emerald-200/70 sm:inline">
                  · {new Date(data.serverTime).toLocaleTimeString()}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-white/25 hover:bg-white/10"
              title="Refresh now"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isValidating ? "animate-spin text-cyan-300" : ""}`}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!data || data.candidates.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-white/25 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
              <span>Candidates</span>
              <Users className="h-4 w-4 text-violet-300" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold">
              {stats?.totalCandidates ?? "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {stats ? `${stats.totalAttempts} total attempts` : "Loading..."}
            </p>
          </div>

          <div className="glass rounded-2xl border-emerald-400/20 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-300">
              <span>Working Now</span>
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-emerald-300">
              {stats?.currentlyWorking ?? "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {stats?.staleInProgress
                ? `${stats.staleInProgress} inactive tab${stats.staleInProgress === 1 ? "" : "s"}`
                : "Heartbeat < 30s"}
            </p>
          </div>

          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-cyan-300">
              <span>Finished</span>
              <CheckCircle2 className="h-4 w-4 text-cyan-300" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-cyan-300">
              {stats?.finished ?? "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Submitted cleanly</p>
          </div>

          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-rose-300">
              <span>Violations</span>
              <ShieldAlert className="h-4 w-4 text-rose-300" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-rose-300">
              {stats?.violation ?? "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Exited window/tab</p>
          </div>

          <div className="glass col-span-2 rounded-2xl p-4 sm:col-span-1">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
              <span>Timed Out</span>
              <TimerOff className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-amber-300">
              {stats?.timedOut ?? "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Auto-submitted at 00:00</p>
          </div>
        </section>

        {/* Controls */}
        <section className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", "All", stats?.totalCandidates],
                ["working", "Currently working", stats?.currentlyWorking],
                ["finished", "Finished", stats?.finished],
                ["violation", "Violation", stats?.violation],
                ["timed_out", "Timed out", stats?.timedOut],
              ] as Array<[FilterKey, string, number | undefined]>
            ).map(([key, label, count]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border-violet-400/50 bg-gradient-to-r from-violet-500 to-blue-500 text-white shadow-md shadow-violet-500/20"
                      : "border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:bg-white/10"
                  }`}
                >
                  <span>{label}</span>
                  {count !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active ? "bg-white/20 text-white" : "bg-white/10 text-slate-400"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search register no. or name..."
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-xs text-white outline-none transition placeholder:text-slate-500 focus:border-violet-400 focus:bg-white/[0.08]"
            />
          </div>
        </section>

        {/* Error Banner */}
        {error && !(error instanceof UnauthorizedError) && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 px-4 py-3 text-xs font-medium text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Failed to fetch candidates: {error.message}</span>
          </div>
        )}

        {/* Table */}
        <section className="glass mt-5 overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.03] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="w-9 px-3 py-3" aria-label="Expand" />
                  <th className="px-3 py-3">Register No.</th>
                  <th className="px-3 py-3">Name</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Latest Score</th>
                  <th className="px-3 py-3">Attempts</th>
                  <th className="px-3 py-3">Started At</th>
                  <th className="px-3 py-3">Elapsed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {isLoading && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-12 text-center text-sm text-slate-400"
                    >
                      Loading candidate attempts...
                    </td>
                  </tr>
                )}

                {!isLoading && filteredCandidates.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-6 py-12 text-center text-sm text-slate-400"
                    >
                      {error
                        ? "Unable to load candidates until the database connection above is configured."
                        : data?.candidates.length === 0
                          ? "No attempts recorded yet. Candidates will appear here as soon as they start the test."
                          : "No candidates match the selected filter or search query."}
                    </td>
                  </tr>
                )}

                {filteredCandidates.map((c) => {
                  const isExpanded = Boolean(expandedRegs[c.registerNumber]);
                  return (
                    <React.Fragment key={c.registerNumber}>
                      <tr
                        tabIndex={0}
                        role="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleExpand(c.registerNumber)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleExpand(c.registerNumber);
                          }
                        }}
                        className={`cursor-pointer transition hover:bg-white/[0.05] ${
                          isExpanded ? "bg-white/[0.04]" : ""
                        }`}
                      >
                        <td className="px-3 py-3 text-slate-400">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-violet-300" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs font-semibold text-cyan-200">
                          {c.registerNumber}
                        </td>
                        <td className="px-3 py-3 font-medium text-white">
                          {c.name}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge
                              status={c.currentStatus}
                              currentlyWorking={c.currentlyWorking}
                            />
                            {c.currentStatus === "in_progress" &&
                              c.lastHeartbeat && (
                                <span className="text-[10px] text-slate-500">
                                  ping {formatRelative(c.lastHeartbeat, data?.serverTime)}
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {c.latestScore !== null ? (
                            <div className="flex flex-col">
                              <span className="font-display font-bold text-white">
                                {c.latestScore}
                                {c.latestTotalMarks !== null && (
                                  <span className="text-xs font-normal text-slate-400">
                                    /{c.latestTotalMarks}
                                  </span>
                                )}
                              </span>
                              {c.attemptCount > 1 && c.bestScore !== null && (
                                <span className="text-[10px] text-slate-400">
                                  Best: {c.bestScore}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="inline-flex min-w-[26px] items-center justify-center rounded-md bg-white/10 px-2 py-0.5 text-xs font-semibold text-slate-200">
                            {c.attemptCount}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-300">
                          {formatTimestamp(c.startedAt)}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-200">
                          {formatDuration(c.elapsedSeconds)}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#070815]/60">
                          <td colSpan={8} className="px-6 py-4">
                            <div className="mb-2 flex items-center justify-between">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-violet-300">
                                Attempt History · {c.name} ({c.registerNumber})
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {c.attempts.length} attempt
                                {c.attempts.length === 1 ? "" : "s"}
                              </p>
                            </div>
                            <div className="overflow-x-auto rounded-xl border border-white/10">
                              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                                <thead>
                                  <tr className="border-b border-white/10 bg-white/[0.03] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    <th className="px-3.5 py-2.5">Attempt #</th>
                                    <th className="px-3.5 py-2.5">PIN Used</th>
                                    <th className="px-3.5 py-2.5">Status</th>
                                    <th className="px-3.5 py-2.5">Score</th>
                                    <th className="px-3.5 py-2.5">Started At</th>
                                    <th className="px-3.5 py-2.5">Last Heartbeat</th>
                                    <th className="px-3.5 py-2.5">Finished At</th>
                                    <th className="px-3.5 py-2.5">Elapsed</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-white/[0.06]">
                                  {c.attempts.map((a) => (
                                    <tr key={a.id} className="text-slate-300">
                                      <td className="px-3.5 py-2.5 font-semibold text-white">
                                        #{a.attemptNumber}
                                      </td>
                                      <td className="px-3.5 py-2.5 font-mono text-slate-300">
                                        {a.pinUsed || "—"}
                                      </td>
                                      <td className="px-3.5 py-2.5">
                                        <StatusBadge
                                          status={a.status}
                                          currentlyWorking={a.currentlyWorking}
                                        />
                                      </td>
                                      <td className="px-3.5 py-2.5 font-semibold text-white">
                                        {a.score !== null
                                          ? `${a.score}${
                                              a.totalMarks !== null
                                                ? `/${a.totalMarks}`
                                                : ""
                                            }`
                                          : "—"}
                                      </td>
                                      <td className="px-3.5 py-2.5">
                                        {formatTimestamp(a.startedAt)}
                                      </td>
                                      <td className="px-3.5 py-2.5 text-slate-400">
                                        {formatRelative(
                                          a.lastHeartbeat,
                                          data?.serverTime
                                        )}
                                      </td>
                                      <td className="px-3.5 py-2.5">
                                        {formatTimestamp(a.finishedAt)}
                                      </td>
                                      <td className="px-3.5 py-2.5 font-mono">
                                        {formatDuration(a.elapsedSeconds)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          Click any candidate row to expand per-attempt history. A candidate is marked{" "}
          <span className="text-emerald-300">Working</span> when their attempt is{" "}
          <code>in_progress</code> and their last heartbeat arrived within 30 seconds.
        </p>
      </main>
    </div>
  );
}
