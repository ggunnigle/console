// Derivations over ended runs: what a run came to, the day it ended on,
// the generations of one node, and where a workflow's runs die. Pure
// functions over the run; nothing here is stored.
import type { Run, StepRun, Workflow } from "@/fake/types";
import { rounds, sumTokens, sumUsd } from "./rounds";

export interface Outcome {
  status: Run["status"];
  // The step a failed or abandoned run stopped at, and how many attempts it used.
  step?: string;
  attempts?: number;
  rounds: number;
  pr?: string;
  commit?: string;
}

export function outcome(run: Run): Outcome {
  const rs = rounds(run);
  const o: Outcome = { status: run.status, rounds: rs.length };
  for (const s of run.step_runs) {
    if (s.evidence?.kind === "url") o.pr = s.evidence.url;
    if (s.evidence?.kind === "commit") o.commit = s.evidence.commit;
  }
  if (run.status === "failed" || run.status === "abandoned") {
    const last = [...run.step_runs].sort((a, b) => a.started_at.localeCompare(b.started_at)).at(-1);
    if (last) {
      o.step = last.step_name;
      o.attempts = run.step_runs.filter((s) => s.step_name === last.step_name).length;
    }
  }
  return o;
}

export const durationMs = (run: Run) => (run.ended_at ? Date.parse(run.ended_at) : Date.now()) - Date.parse(run.created_at);

export const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface Day {
  day: string;
  runs: Run[];
  done: number;
  failed: number;
  abandoned: number;
  tokens: number;
  wallMs: number;
}

export function byDay(runs: Run[]): Day[] {
  const m = new Map<string, Run[]>();
  for (const r of runs) {
    const k = dayOf(r.ended_at ?? r.created_at);
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, rs]) => ({
      day,
      runs: rs.sort((a, b) => (b.ended_at ?? "").localeCompare(a.ended_at ?? "")),
      done: rs.filter((r) => r.status === "done").length,
      failed: rs.filter((r) => r.status === "failed").length,
      abandoned: rs.filter((r) => r.status === "abandoned").length,
      tokens: rs.reduce((n, r) => n + sumTokens(r.step_runs), 0),
      wallMs: rs.reduce((n, r) => n + durationMs(r), 0),
    }));
}

export interface Lineage {
  node_ref: string;
  node_title: string;
  generations: Run[]; // ascending
  latest: Run;
  tokens: number; // across every generation: what the node really cost
  wallMs: number;
  delivered: boolean;
}

export function byNode(runs: Run[]): Lineage[] {
  const m = new Map<string, Run[]>();
  for (const r of runs) m.set(r.node_ref, [...(m.get(r.node_ref) ?? []), r]);
  return [...m.values()]
    .map((gens) => {
      const generations = gens.sort((a, b) => a.generation - b.generation);
      const latest = generations.at(-1)!;
      return {
        node_ref: latest.node_ref,
        node_title: latest.node_title,
        generations,
        latest,
        tokens: gens.reduce((n, r) => n + sumTokens(r.step_runs), 0),
        wallMs: gens.reduce((n, r) => n + durationMs(r), 0),
        delivered: latest.status === "done",
      };
    })
    .sort((a, b) => (b.latest.ended_at ?? "").localeCompare(a.latest.ended_at ?? ""));
}

export interface StepStat {
  name: string;
  kind: Workflow["steps"][number]["kind"];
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
export function funnels(runs: Run[]): Funnel[] {
  const m = new Map<string, Run[]>();
  for (const r of runs) {
    const k = `${r.workflow.name}@${r.workflow.version}`;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.values()]
    .map((rs) => {
      const wf = rs[0].workflow;
      const steps = wf.steps.map((ws): StepStat => {
        const st: StepStat = { name: ws.name, kind: ws.kind, reached: 0, passed: 0, diedHere: 0, retried: 0, attempts: 0, revises: 0, tokens: 0, usd: 0, cost: (unit) => (unit === "usd" ? st.usd : st.tokens) };
        for (const r of rs) {
          const mine = r.step_runs.filter((s) => s.step_name === ws.name);
          if (!mine.length) continue;
          st.reached += 1;
          st.attempts += mine.length;
          if (mine.length > 1) st.retried += 1;
          if (mine.some((s) => s.status === "closed")) st.passed += 1;
          st.tokens += sumTokens(mine);
          st.usd += sumUsd(mine) ?? 0;
          st.revises += r.step_runs.filter((s) => s.feedback_from && mine.some((v) => v.id === s.feedback_from)).length;
          const o = outcome(r);
          if (o.step === ws.name && (r.status === "failed" || r.status === "abandoned")) st.diedHere += 1;
        }
        return st;
      });
      const f: Funnel = {
        workflow: wf.name,
        version: wf.version,
        runs: rs.length,
        done: rs.filter((r) => r.status === "done").length,
        steps,
        tokens: rs.reduce((n, r) => n + sumTokens(r.step_runs), 0),
        usd: rs.reduce((n, r) => n + (sumUsd(r.step_runs) ?? 0), 0),
        cost: (unit) => (unit === "usd" ? f.usd : f.tokens),
        medianMs: median(rs.map(durationMs)),
      };
      return f;
    })
    .sort((a, b) => b.runs - a.runs);
}

export const stepRunsOf = (run: Run, name: string): StepRun[] => run.step_runs.filter((s) => s.step_name === name);
