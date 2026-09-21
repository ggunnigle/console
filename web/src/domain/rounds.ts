// docs/domain-model.md §Round, §Workflow position, §Waterfall. Pure
// functions over the run; the paper test's derive.py in TypeScript.
import type { Run, StepRun, StepRunStatus } from "@/fake/types";

export interface Round {
  index: number; // 1-based
  cause?: StepRun; // the step run whose verdict opened this round
  steps: StepRun[];
  live: boolean;
}

export function rounds(run: Run): Round[] {
  const ordered = [...run.step_runs].sort((a, b) => a.started_at.localeCompare(b.started_at));
  const out: Round[] = [];
  let cur: StepRun[] = [];
  let cause: StepRun | undefined;
  for (const s of ordered) {
    if (s.feedback_from) {
      out.push({ index: out.length + 1, cause, steps: cur, live: false });
      cur = [];
      cause = run.step_runs.find((x) => x.id === s.feedback_from);
    }
    cur.push(s);
  }
  out.push({ index: out.length + 1, cause, steps: cur, live: true });
  return out;
}

export type PositionStatus = "not_started" | "running" | "closed" | "failed" | "waiting" | "superseded";

export interface Position {
  step: string;
  status: PositionStatus;
  latest?: StepRun;
  attempts: number;
}

// The stepper: each workflow step marked by its latest attempt in the live round.
export function position(run: Run): Position[] {
  const live = rounds(run).at(-1)!;
  return run.workflow.steps.map((ws) => {
    const all = run.step_runs.filter((s) => s.step_name === ws.name);
    const inLive = live.steps.filter((s) => s.step_name === ws.name);
    const latest = (inLive.length ? inLive : all).at(-1);
    let status: PositionStatus = "not_started";
    if (latest) {
      if (!inLive.length) status = "superseded";
      else if (latest.status === "running") status = latest.kind === "gate" ? "waiting" : "running";
      else if (latest.status === "closed") status = "closed";
      else if (latest.status === "failed" || latest.status === "aborted") status = "failed";
      else status = "superseded";
    }
    return { step: ws.name, status, latest, attempts: all.length };
  });
}

export function tokens(steps: StepRun[]): Record<string, { in: number; out: number; cache: number }> {
  const t: Record<string, { in: number; out: number; cache: number }> = {};
  for (const s of steps)
    for (const m of s.totals) {
      const e = (t[m.model] ??= { in: 0, out: 0, cache: 0 });
      e.in += m.input_tokens;
      e.out += m.output_tokens;
      e.cache += m.cache_read_tokens;
    }
  return t;
}

export function sumTokens(steps: StepRun[]): number {
  return Object.values(tokens(steps)).reduce((a, b) => a + b.in + b.out, 0);
}

// Dollars as the service reported them, summed; undefined when no row
// carried a figure, so the screen can say "tokens" instead of "$0".
export function sumUsd(steps: StepRun[]): number | undefined {
  let n = 0;
  let any = false;
  for (const s of steps)
    for (const m of s.totals)
      if (m.usd !== undefined) {
        n += m.usd;
        any = true;
      }
  return any ? n : undefined;
}

export function fmtUsd(n: number | undefined): string {
  if (n === undefined) return "—";
  if (n >= 100) return `$${Math.round(n)}`;
  if (n >= 10) return `$${n.toFixed(1)}`;
  return `$${n.toFixed(2)}`;
}

export function durationMs(s: StepRun, now: number): number {
  return (s.ended_at ? Date.parse(s.ended_at) : now) - Date.parse(s.started_at);
}

export function fmtDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return `${m}m ${s.toString().padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${(m % 60).toString().padStart(2, "0")}m`;
}

export function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}

export const statusLabel: Record<StepRunStatus, string> = {
  running: "running",
  closed: "closed",
  failed: "failed",
  aborted: "aborted",
  superseded: "superseded",
};
