// Derivations over ended runs: what a run came to, the day it ended on,
// the generations of one node, and where a workflow's runs die. Pure
// functions over the run; nothing here is stored.
import { RunStatus, StepKind, StepRunStatus, type Step } from "@/gen/mill/v1/mill_pb";
import { Status, type Node } from "@/gen/dagger/v1/dagger_pb";
import type { ConsoleRun } from "./run";
import { toMs } from "./time";
import { rounds, sumTokens, sumUsd } from "./rounds";

export interface Outcome {
  status: RunStatus;
  // The step a failed or abandoned run stopped at, and how many attempts it used.
  step?: string;
  attempts?: number;
  rounds: number;
  pr?: string;
  commit?: string;
}

export function outcome(run: ConsoleRun): Outcome {
  const rs = rounds(run.stepRuns);
  const o: Outcome = { status: run.run.status, rounds: rs.length };
  for (const s of run.stepRuns) {
    if (s.evidence?.value.case === "url") o.pr = s.evidence.value.value;
    if (s.evidence?.value.case === "commit") o.commit = s.evidence.value.value;
  }
  if (run.run.status === RunStatus.FAILED || run.run.status === RunStatus.ABANDONED) {
    const last = [...run.stepRuns].sort((a, b) => toMs(a.stepRun?.startedAt) - toMs(b.stepRun?.startedAt)).at(-1);
    if (last) {
      o.step = last.stepRun?.stepName;
      o.attempts = stepRunsOf(run, last.stepRun?.stepName ?? "").length;
    }
  }
  return o;
}

export const durationMs = (run: ConsoleRun) => (run.run.endedAt ? toMs(run.run.endedAt) : Date.now()) - toMs(run.run.createdAt);

// A day key (YYYY-MM-DD) for a moment in ms since epoch.
export const dayOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface Day {
  day: string;
  runs: ConsoleRun[];
  done: number;
  failed: number;
  abandoned: number;
  tokens: number;
  wallMs: number;
}

export function byDay(runs: ConsoleRun[]): Day[] {
  const m = new Map<string, ConsoleRun[]>();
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
      tokens: rs.reduce((n, r) => n + sumTokens(r.stepRuns), 0),
      wallMs: rs.reduce((n, r) => n + durationMs(r), 0),
    }));
}

export interface Lineage {
  nodeRef: string;
  nodeTitle: string;
  generations: ConsoleRun[]; // ascending
  latest: ConsoleRun;
  tokens: number; // across every generation: what the node really cost
  wallMs: number;
  delivered: boolean;
}

export function byNode(runs: ConsoleRun[]): Lineage[] {
  const m = new Map<string, ConsoleRun[]>();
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
        tokens: gens.reduce((n, r) => n + sumTokens(r.stepRuns), 0),
        wallMs: gens.reduce((n, r) => n + durationMs(r), 0),
        delivered: latest.run.status === RunStatus.DONE,
      };
    })
    .sort((a, b) => toMs(b.latest.run.endedAt) - toMs(a.latest.run.endedAt));
}

export interface StepStat {
  name: string;
  kind: StepKind;
  reached: number; // runs that started the step
  passed: number; // runs that closed it at least once
  diedHere: number; // runs whose last step run was this step, and that failed or were abandoned
  retried: number; // runs that needed more than one attempt
  attempts: number; // total attempts
  revises: number; // rounds opened by this step's verdict
  tokens: number;
  usd: number;
  cost: (unit: "usd" | "tokens") => number;
}

export interface Funnel {
  workflow: string;
  version: string;
  runs: number;
  done: number;
  steps: StepStat[];
  tokens: number;
  usd: number;
  cost: (unit: "usd" | "tokens") => number;
  medianMs: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

// Where runs die, per workflow version: each step as a funnel stage.
export function funnels(runs: ConsoleRun[]): Funnel[] {
  const m = new Map<string, ConsoleRun[]>();
  for (const r of runs) {
    const k = `${r.workflow.name}@${r.workflow.version}`;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.values()]
    .map((rs) => {
      const wf = rs[0].workflow;
      const steps = wf.steps.map((ws: Step): StepStat => {
        const st: StepStat = { name: ws.name, kind: ws.kind, reached: 0, passed: 0, diedHere: 0, retried: 0, attempts: 0, revises: 0, tokens: 0, usd: 0, cost: (unit) => (unit === "usd" ? st.usd : st.tokens) };
        for (const r of rs) {
          const mine = stepRunsOf(r, ws.name);
          if (!mine.length) continue;
          st.reached += 1;
          st.attempts += mine.length;
          if (mine.length > 1) st.retried += 1;
          if (mine.some((s) => s.stepRun?.status === StepRunStatus.CLOSED)) st.passed += 1;
          st.tokens += sumTokens(mine);
          st.usd += sumUsd(mine) ?? 0;
          st.revises += r.stepRuns.filter((s) => s.stepRun?.feedbackFrom && mine.some((v) => v.stepRun?.id === s.stepRun?.feedbackFrom)).length;
          const o = outcome(r);
          if (o.step === ws.name && (r.run.status === RunStatus.FAILED || r.run.status === RunStatus.ABANDONED)) st.diedHere += 1;
        }
        return st;
      });
      const f: Funnel = {
        workflow: wf.name,
        version: wf.version,
        runs: rs.length,
        done: rs.filter((r) => r.run.status === RunStatus.DONE).length,
        steps,
        tokens: rs.reduce((n, r) => n + sumTokens(r.stepRuns), 0),
        usd: rs.reduce((n, r) => n + (sumUsd(r.stepRuns) ?? 0), 0),
        cost: (unit) => (unit === "usd" ? f.usd : f.tokens),
        medianMs: median(rs.map(durationMs)),
      };
      return f;
    })
    .sort((a, b) => b.runs - a.runs);
}

export const stepRunsOf = (run: ConsoleRun, name: string) => run.stepRuns.filter((s) => s.stepRun?.stepName === name);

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
