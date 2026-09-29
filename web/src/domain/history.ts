// Derivations over ended runs: what a run came to, the day it ended on, and
// the generations of one node. Pure functions over the run; nothing here is
// stored.
import { RunStatus, type ModelTotals, type Run, type RunSummary, type StepRunDetail } from "@/gen/mill/v1/mill_pb";
import { Status, type Node } from "@/gen/skift/v1/skift_pb";
import type { ConsoleRun, HistoryRun } from "./run";
import { toMs } from "./time";
import { sumTokens as sumTokensOfTotals } from "./cost";

export interface Outcome {
  status: RunStatus;
  // The step a failed or abandoned run stopped at, and how many attempts it used.
  step?: string;
  attempts?: number;
  rounds: number;
}

// current_step/current_attempt are assumed to describe the same step
// last_step/last_step_status do for a FAILED/ABANDONED run: the step that
// ended the run was never closed, so it is still "current" when the run
// stops. Checked end to end by e2e/runs-history.spec.ts's "abandoned at
// review-plan" assertion against the scripted harness.
export function outcome(summary: RunSummary): Outcome {
  const status = summary.run?.status ?? RunStatus.UNSPECIFIED;
  const o: Outcome = { status, rounds: Number(summary.rounds) };
  if (status === RunStatus.FAILED || status === RunStatus.ABANDONED) {
    o.step = summary.lastStep || undefined;
    o.attempts = Number(summary.currentAttempt);
  }
  return o;
}

export const durationMs = (run: { run: Run }) => (run.run.endedAt ? toMs(run.run.endedAt) : Date.now()) - toMs(run.run.createdAt);

// A day key (YYYY-MM-DD) for a moment in ms since epoch.
export const dayOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// The day strip's own shape: every RunSummary in the window, not just the
// page, so its counts and totals cover the whole window ListRuns's own
// limit clamp allows (Risks: 200 rows).
export interface DayTotal {
  day: string;
  count: number;
  done: number;
  failed: number;
  abandoned: number;
  totals: ModelTotals[];
}

export function dayTotals(summaries: RunSummary[]): DayTotal[] {
  const m = new Map<string, RunSummary[]>();
  for (const s of summaries) {
    if (!s.run) continue;
    const k = dayOf(s.run.endedAt ? toMs(s.run.endedAt) : toMs(s.run.createdAt));
    m.set(k, [...(m.get(k) ?? []), s]);
  }
  return [...m.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, ss]) => ({
      day,
      count: ss.length,
      done: ss.filter((s) => s.run?.status === RunStatus.DONE).length,
      failed: ss.filter((s) => s.run?.status === RunStatus.FAILED).length,
      abandoned: ss.filter((s) => s.run?.status === RunStatus.ABANDONED).length,
      totals: ss.flatMap((s) => s.totals),
    }));
}

export interface Day {
  day: string;
  runs: HistoryRun[];
  done: number;
  failed: number;
  abandoned: number;
  tokens: number;
  wallMs: number;
}

export function byDay(runs: HistoryRun[]): Day[] {
  const m = new Map<string, HistoryRun[]>();
  for (const r of runs) {
    const k = dayOf(r.run.endedAt ? toMs(r.run.endedAt) : toMs(r.run.createdAt));
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, rs]) => ({
      day,
      runs: rs.sort((a, b) => toMs(b.run.endedAt) - toMs(a.run.endedAt)),
      done: rs.filter((r) => r.run.status === RunStatus.DONE).length,
      failed: rs.filter((r) => r.run.status === RunStatus.FAILED).length,
      abandoned: rs.filter((r) => r.run.status === RunStatus.ABANDONED).length,
      tokens: rs.reduce((n, r) => n + sumTokensOfTotals(r.summary.totals), 0),
      wallMs: rs.reduce((n, r) => n + durationMs(r), 0),
    }));
}

export interface Lineage {
  nodeRef: string;
  nodeTitle: string;
  generations: HistoryRun[]; // ascending
  latest: HistoryRun;
  tokens: number; // across every generation: what the node really cost
  wallMs: number;
  delivered: boolean;
}

export function byNode(runs: HistoryRun[]): Lineage[] {
  const m = new Map<string, HistoryRun[]>();
  for (const r of runs) m.set(r.node.reference, [...(m.get(r.node.reference) ?? []), r]);
  return [...m.values()]
    .map((gens) => {
      const generations = gens.sort((a, b) => Number(a.run.generation - b.run.generation));
      const latest = generations.at(-1)!;
      return {
        nodeRef: latest.node.reference,
        nodeTitle: latest.node.title,
        generations,
        latest,
        tokens: gens.reduce((n, r) => n + sumTokensOfTotals(r.summary.totals), 0),
        wallMs: gens.reduce((n, r) => n + durationMs(r), 0),
        delivered: latest.run.status === RunStatus.DONE,
      };
    })
    .sort((a, b) => toMs(b.latest.run.endedAt) - toMs(a.latest.run.endedAt));
}

export const stepRunsByName = (steps: StepRunDetail[], name: string) => steps.filter((s) => s.stepRun?.stepName === name);
export const stepRunsOf = (run: ConsoleRun, name: string) => stepRunsByName(run.stepRuns, name);

export interface Progress {
  done: number;
  total: number;
  partial: boolean;
}

// docs/domain-model.md §Progress: done/total over an epic's descendants,
// excluding dropped ones. `nodes` is every node the caller already fetched
// (typically one ListNodes page); `cap` is that page's ceiling, and `partial`
// marks a fraction that may be missing further descendants past it.
export function progress(nodes: Node[], rootRef: string, cap?: number): Progress {
  const root = nodes.find((n) => n.reference === rootRef);
  const byParent = new Map<string, Node[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const siblings = byParent.get(n.parentId);
    if (siblings) siblings.push(n);
    else byParent.set(n.parentId, [n]);
  }
  const descendants: Node[] = [];
  const seen = new Set<string>();
  const stack = root ? [root.id] : [];
  while (stack.length) {
    const id = stack.pop()!;
    for (const child of byParent.get(id) ?? []) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      descendants.push(child);
      stack.push(child.id);
    }
  }
  return {
    done: descendants.filter((n) => n.status === Status.DONE).length,
    total: descendants.filter((n) => n.status !== Status.DROPPED).length,
    partial: cap !== undefined && nodes.length >= cap,
  };
}
