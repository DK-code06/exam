import Link from "next/link";
import { ArrowRight, ShieldCheck, Timer } from "lucide-react";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <div className="mb-8 flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 font-display text-base font-extrabold text-[#0a0b1a]">
          IA
        </div>
        <div>
          <p className="font-display text-lg font-bold leading-tight">
            Infosys Aptitude Test
          </p>
          <p className="text-xs text-slate-400">
            Systems Engineer — Preparation Event
          </p>
        </div>
      </div>

      <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
        Exam Delivery &amp; <span className="grad-text">Live Admin Portal</span>
      </h1>
      <p className="mt-4 max-w-2xl text-base text-slate-300">
        Candidates take the full-screen timed aptitude test with offline resilience
        and real-time heartbeat tracking. Invigilators monitor active attempts,
        scores, and violations from the admin dashboard.
      </p>

      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        <Link
          href="/exam"
          className="glass group flex flex-col justify-between rounded-2xl p-6 transition hover:border-violet-400/50 hover:bg-white/[0.07]"
        >
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <Timer className="h-5 w-5" />
            </div>
            <h2 className="font-display text-xl font-bold">Candidate Exam</h2>
            <p className="mt-2 text-sm text-slate-400">
              30 multiple-choice questions, 30-minute timer, full-screen guard,
              and instant score breakdown on submission.
            </p>
          </div>
          <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-violet-300 transition group-hover:translate-x-1">
            Start the Test <ArrowRight className="h-4 w-4" />
          </span>
        </Link>

        <Link
          href="/admin"
          className="glass group flex flex-col justify-between rounded-2xl p-6 transition hover:border-cyan-400/50 hover:bg-white/[0.07]"
        >
          <div>
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="font-display text-xl font-bold">Admin Dashboard</h2>
            <p className="mt-2 text-sm text-slate-400">
              Password-protected live monitor showing working candidates,
              heartbeats, attempt history, scores, and violations.
            </p>
          </div>
          <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 transition group-hover:translate-x-1">
            Open Admin Console <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      </div>
    </main>
  );
}
