// docs/domain-model.md §Round, §Workflow position, §Waterfall. Pure
// functions over generated messages; the paper test's derive.py in TypeScript.
import { FindingSeverity, RunStatus, StepKind, StepRunStatus, type Finding, type Run, type StepRunDetail, type Verdict, type Workflow } from "@/gen/mill/v1/mill_pb";
import { toMs } from "./time";
import { sumTokens as sumTokensOfTotals, sumUsd as sumUsdOfTotals, fmtUsd } from "./cost";

export interface Round {
  index: number; // 1-based
  cause?: StepRunDetail; // the step run whose verdict opened this round
  steps: StepRunDetail[];
  live: boolean;
}

export function rounds(steps: StepRunDetail[]): Round[] {
  const ordered = [...steps].sort((a, b) => toMs(a.stepRun?.startedAt) - toMs(b.stepRun?.startedAt));
  const out: Round[] = [];
  let cur: StepRunDetail[] = [];
  let cause: StepRunDetail | undefined;
  for (const s of ordered) {
    if (s.stepRun?.feedbackFrom) {
      out.push({ index: out.length + 1, cause, steps: cur, live: false });
      cur = [];
      cause = steps.find((x) => x.stepRun?.id === s.stepRun?.feedbackFrom);
    }
    cur.push(s);
  }
  out.push({ index: out.length + 1, cause, steps: cur, live: true });
  return out;
}

// The verdict that failed a round's cause, if mill returned one: absent for
// evidence of another kind (or none), which is the shape a mill older than
// mill#78 returns for a revise.
export function causeVerdict(cause?: StepRunDetail): Verdict | undefined {
  return cause?.evidence?.value.case === "verdict" ? cause.evidence.value.value : undefined;
}

export function blockingFindings(verdict?: Verdict): Finding[] {
  return verdict?.findings.filter((f) => f.severity === FindingSeverity.BLOCKING) ?? [];
}

export type PositionStatus = "not_started" | "running" | "closed" | "failed" | "waiting" | "superseded";

export interface Position {
  step: string;
  status: PositionStatus;
  latest?: StepRunDetail;
  attempts: number;
}

// The stepper: each workflow step marked by its latest attempt in the live round.
export function position(workflow: Workflow, steps: StepRunDetail[]): Position[] {
  const live = rounds(steps).at(-1)!;
  return workflow.steps.map((ws) => {
    const all = steps.filter((s) => s.stepRun?.stepName === ws.name);
    const inLive = live.steps.filter((s) => s.stepRun?.stepName === ws.name);
    const latest = (inLive.length ? inLive : all).at(-1);
    let status: PositionStatus = "not_started";
    if (latest) {
      if (!inLive.length) status = "superseded";
      else if (latest.stepRun?.status === StepRunStatus.RUNNING) status = ws.kind === StepKind.GATE ? "waiting" : "running";
      else if (latest.stepRun?.status === StepRunStatus.CLOSED) status = "closed";
      else if (latest.stepRun?.status === StepRunStatus.FAILED || latest.stepRun?.status === StepRunStatus.ABORTED) status = "failed";
      else status = "superseded";
    }
    return { step: ws.name, status, latest, attempts: all.length };
  });
}

// The stepper's own notion of "current": the running/waiting/failed step,
// else the last closed one.
export function currentPosition(pos: Position[]): Position | undefined {
  return pos.find((p) => p.status === "running" || p.status === "waiting" || p.status === "failed") ?? pos.findLast((p) => p.status === "closed");
}

// Which steps a rerun chooser may offer: up to and including the current
// step, filtered to steps the ledger has an attempt for.
export function rerunnableSteps(workflow: Workflow, steps: StepRunDetail[]): Position[] {
  const pos = position(workflow, steps);
  const cur = currentPosition(pos);
  const end = cur ? pos.indexOf(cur) + 1 : 0;
  return pos.slice(0, end).filter((p) => p.attempts > 0);
}

export interface WaterfallBar {
  step: StepRunDetail;
  startMs: number;
  endMs: number;
  round: number; // 1-based
}

export interface Waterfall {
  bars: WaterfallBar[];
  startMs: number; // the run's created_at
  endMs: number; // the run's ended_at, or `now` while it runs
}

// docs/domain-model.md §Waterfall: each step run as a bar from started_at to
// ended_at (or now, while running), grouped by round; the run's own span is
// created_at to ended_at (or now).
export function waterfall(run: Run, steps: StepRunDetail[], now: number): Waterfall {
  const rs = rounds(steps);
  const bars: WaterfallBar[] = rs.flatMap((r) =>
    r.steps.map((s) => ({
      step: s,
      startMs: toMs(s.stepRun?.startedAt),
      endMs: s.stepRun?.endedAt ? toMs(s.stepRun.endedAt) : now,
      round: r.index,
    })),
  );
  return { bars, startMs: toMs(run.createdAt), endMs: run.endedAt ? toMs(run.endedAt) : now };
}

export function tokens(steps: StepRunDetail[]): Record<string, { in: number; out: number; cache: number; usd: number; priced: boolean }> {
  const t: Record<string, { in: number; out: number; cache: number; usd: number; priced: boolean }> = {};
  for (const s of steps)
    for (const m of s.totals) {
      const e = (t[m.model] ??= { in: 0, out: 0, cache: 0, usd: 0, priced: false });
      e.in += Number(m.inputTokens);
      e.out += Number(m.outputTokens);
      e.cache += Number(m.cacheReadTokens);
      // A model's usd/priced can vary between calls if mill's rate table
      // changed mid-run; summed only over the calls that were priced, same
      // rule as sumUsd (cost.ts), so an unpriced call never drags this to 0.
      if (m.priced) {
        e.usd += m.usd;
        e.priced = true;
      }
    }
  return t;
}

export function sumTokens(steps: StepRunDetail[]): number {
  return sumTokensOfTotals(steps.flatMap((s) => s.totals));
}

// Dollars as the service reported them, summed; undefined when no row
// carried a figure, so the screen can say "tokens" instead of "$0".
export function sumUsd(steps: StepRunDetail[]): number | undefined {
  return sumUsdOfTotals(steps.flatMap((s) => s.totals));
}

export { fmtUsd };

export function durationMs(s: StepRunDetail, now: number): number {
  return (s.stepRun?.endedAt ? toMs(s.stepRun.endedAt) : now) - toMs(s.stepRun?.startedAt);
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
  [StepRunStatus.UNSPECIFIED]: "unspecified",
  [StepRunStatus.RUNNING]: "running",
  [StepRunStatus.CLOSED]: "closed",
  [StepRunStatus.FAILED]: "failed",
  [StepRunStatus.ABORTED]: "aborted",
  [StepRunStatus.SUPERSEDED]: "superseded",
};

export const runStatusLabel: Record<RunStatus, string> = {
  [RunStatus.UNSPECIFIED]: "unspecified",
  [RunStatus.SELECTING]: "selecting",
  [RunStatus.RUNNING]: "running",
  [RunStatus.WAITING]: "waiting",
  [RunStatus.PARKED]: "parked",
  [RunStatus.DONE]: "done",
  [RunStatus.FAILED]: "failed",
  [RunStatus.ABANDONED]: "abandoned",
  [RunStatus.STOPPED]: "stopped",
};
