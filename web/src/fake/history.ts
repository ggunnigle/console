// A fortnight of ended runs, generated from a fixed seed so every reload
// tells the same story: nodes delivered first time, nodes that failed and
// were rerun as a later generation, a workflow version that regressed, and
// a step that eats most of the retries. This is what `ListRuns` will page
// through once it lands.
import type { Run, Workflow, StepRunStatus, StepRun, Finding } from "./types";
import { feature, NOW } from "./run";
import { build, mk, type Row } from "./synth";

export const quickfix: Workflow = {
  name: "quick-fix",
  version: "a91c33e0d2b7",
  steps: [
    { name: "toolchain", kind: "preparatory", evidence: "exit", retries: 0 },
    { name: "gather-context", kind: "skill", session: "implement", skill: "quick-fix/gather-context", evidence: "artifact", retries: 2, harness: { model: "sonnet", effort: "medium" } },
    { name: "implement", kind: "skill", session: "implement", skill: "quick-fix/implement", evidence: "artifact", retries: 2, harness: { model: "sonnet", effort: "high" } },
    { name: "commit", kind: "skill", session: "implement", skill: "quick-fix/commit", evidence: "commit", retries: 2, harness: { model: "sonnet", effort: "medium" } },
    { name: "clean-tree", kind: "check", evidence: "exit", on_failure: "revise implement", retries: 3 },
    { name: "pr", kind: "skill", session: "implement", skill: "quick-fix/pr", evidence: "url", retries: 2, harness: { model: "sonnet", effort: "medium" } },
    { name: "review", kind: "skill", session: "review", skill: "review", evidence: "verdict", on_failure: "revise implement", retries: 2, harness: { model: "opus", effort: "high" } },
    { name: "merge", kind: "gate", evidence: "status", retries: 1 },
  ],
};

// An older feature workflow version that shipped a worse review-plan skill
// for two days, so the "by workflow version" comparison has a story.
const featureOld: Workflow = { ...feature, version: "0c4d19e7b3a5" };

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const titles = [
  "Command palette resolves slug#number",
  "Health dots read both services",
  "Project page: epics as swimlanes",
  "Board cards carry human_touched",
  "Step page: attempt switcher",
  "Evidence chip for each kind",
  "Waterfall: gaps between bars",
  "Grid: revise as an arrow",
  "Settings: transport per service",
  "Worker page: heartbeats",
  "Breadcrumb on the run page",
  "Inbox sorts gates first",
  "Round header shows the cause",
  "Tokens beside time on every card",
  "Transcript renders tool cards",
  "Phone: rail becomes a sheet",
  "Subscribe before the first fetch",
  "Cancel shows the wait",
  "Rerun picks a step",
  "Node page: blocked by and blocking",
  "Progress as a fraction, never a percent",
  "Burndown: scoped against trend",
  "Search params own the filters",
  "404 for an unknown run id",
];

const workers = ["core/mill-1", "core/mill-2", "core/mill-3"];
const MIN = 60_000;

interface Plan {
  outcome: "done" | "failed" | "abandoned";
  failAt?: "review-plan" | "clean-tree" | "implement" | "review";
  revise: boolean;
}

// Lay a run's step runs out along the clock, oldest first, and return the
// rows plus how long it took. `at` is minutes before NOW when it began.
function lay(wf: Workflow, at: number, plan: Plan, r: () => number, pr: number): { rows: Row[]; ended: number } {
  const rows: Row[] = [];
  let t = at;
  const attempts: Record<string, number> = {};
  const dur = (s: Workflow["steps"][number]) => {
    if (s.kind === "preparatory") return 1;
    if (s.kind === "check") return 0.1;
    if (s.kind === "gate") return s.name === "merge" ? 5 + r() * 35 : 0.2;
    if (s.name === "implement") return 12 + r() * 20;
    return 3 + r() * 8;
  };
  const idOf = (i: number) => `%%-${String(i + 1).padStart(2, "0")}`;
  const closedEvidence = (s: Workflow["steps"][number]): Partial<StepRun> => {
    switch (s.evidence) {
      case "exit": return { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } };
      case "artifact": return { exit: { status: 0 }, evidence: { kind: "artifact", digest: `sha256:${Math.floor(r() * 0xffff).toString(16).padStart(4, "0")}…` } };
      case "commit": return { exit: { status: 0 }, evidence: { kind: "commit", commit: Math.floor(r() * 0xfffffff).toString(16).padStart(7, "0") } };
      case "url": return { exit: { status: 0 }, evidence: { kind: "url", url: `https://github.com/steading-ai/steading/pull/${pr}` } };
      case "verdict": return { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } };
      case "gate": return { auto_approved: true, evidence: { kind: "gate", gate: "auto", auto: true } };
      case "status": return { evidence: { kind: "status", status: "merged" } };
      default: return {};
    }
  };
  const findings = (crit: string, text: string): Finding[] => [{ severity: "blocking", criterion: crit, summary: text }];
  const push = (s: Workflow["steps"][number], status: StepRunStatus, extra: Partial<StepRun> = {}) => {
    attempts[s.name] = (attempts[s.name] ?? 0) + 1;
    const d = dur(s);
    rows.push([s.name, attempts[s.name], status, t, t - d, extra]);
    t -= d + r() * 0.5;
    return rows.length - 1;
  };

  let i = 0;
  const steps = wf.steps;
  const step = (name: string) => steps.find((s) => s.name === name)!;
  // Walk until the failing step, or the end.
  for (; i < steps.length; i++) {
    const s = steps[i];
    if (plan.outcome === "abandoned" && i === Math.floor(steps.length / 2)) {
      push(s, "aborted", { exit: { status: 137, reason: "cancelled by operator" } });
      return { rows, ended: t };
    }
    if (plan.outcome === "failed" && s.name === plan.failAt) break;
    if (plan.revise && s.name === "review") {
      // One revise round: the verdict, then implement onward again.
      const verdict = push(s, "closed", { exit: { status: 0 }, evidence: { kind: "verdict", decision: "revise", findings: findings("AC-3", "The empty state is not covered by a scenario.") } });
      const from = steps.findIndex((x) => x.name === "implement");
      for (let j = from; j < i; j++) {
        push(steps[j], "closed", { ...closedEvidence(steps[j]), ...(j === from ? { feedback_from: idOf(verdict) } : {}) });
      }
      push(s, "closed", closedEvidence(s));
      continue;
    }
    push(s, "closed", closedEvidence(s));
  }
  if (plan.outcome === "failed" && plan.failAt) {
    const s = step(plan.failAt);
    const n = s.retries + 1;
    for (let k = 0; k < n; k++) {
      const last = k === n - 1;
      if (s.evidence === "verdict") {
        const v = push(s, last ? "failed" : "closed", { exit: { status: 0 }, evidence: { kind: "verdict", decision: "revise", findings: findings("AC-1", k === 0 ? "The plan does not say where the fact comes from." : "Still unsourced; the derivation is asserted, not shown.") } });
        if (!last) {
          const revised = s.name === "review-plan" ? "plan" : "implement";
          push(step(revised), "closed", { ...closedEvidence(step(revised)), feedback_from: idOf(v) });
        }
      } else if (s.evidence === "exit") {
        push(s, "failed", { exit: { status: 1 }, evidence: { kind: "exit", status: 1, output: " M web/src/routeTree.gen.ts" } });
      } else {
        push(s, "failed", { exit: { status: 1, reason: "harness exited 1" } });
      }
    }
  }
  return { rows, ended: t };
}

function generate(): Run[] {
  const r = rng(20260920);
  const out: Run[] = [];
  const lastOutcome: Record<number, { gen: number; failed: boolean }> = {};
  let pr = 20;
  let seq = 0;
  // Oldest day first, so a rerun lands after the failure it answers.
  for (let day = 14; day >= 1; day--) {
    const n = 2 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      // A rerun of a node whose last run did not deliver, or a node no run
      // has touched. A delivered node is closed and never runs again.
      const retry = Object.entries(lastOutcome).filter(([, v]) => v.failed);
      let num: number;
      if (retry.length && r() < 0.6) {
        num = Number(retry[Math.floor(r() * retry.length)][0]);
      } else {
        num = 20 + Object.keys(lastOutcome).length;
      }
      const gen = (lastOutcome[num]?.gen ?? 0) + 1;
      const roll = r();
      const old = day >= 9 && day <= 10;
      // The old feature version regressed review-plan; most of its runs died there.
      const outcome: Plan["outcome"] = old ? (roll < 0.3 ? "done" : "failed") : roll < 0.66 ? "done" : roll < 0.93 ? "failed" : "abandoned";
      const quick = r() < 0.35;
      const wf = quick ? quickfix : old ? featureOld : feature;
      const failAt: Plan["failAt"] = quick
        ? (r() < 0.6 ? "clean-tree" : "review")
        : old ? (r() < 0.75 ? "review-plan" : "review") : (["review-plan", "clean-tree", "implement", "review"] as const)[Math.floor(r() * 4)];
      const plan: Plan = { outcome, failAt: outcome === "failed" ? failAt : undefined, revise: outcome === "done" && r() < 0.3 };
      const at = day * 24 * 60 - (9 + r() * 12) * 60;
      pr += 1;
      const { rows, ended } = lay(wf, at, plan, r, pr);
      seq += 1;
      const id = `01M2Z7RUN0HIST00000000${String(seq).padStart(4, "0")}`;
      const stepRuns = build(id, rows.map((row) => [row[0], row[1], row[2], row[3], row[4], row[5] ? JSON.parse(JSON.stringify(row[5]).replaceAll("%%", id.slice(-4))) : undefined]), wf, 0.6 + r() * 0.8);
      lastOutcome[num] = { gen, failed: outcome !== "done" };
      out.push(
        mk({
          id,
          node_ref: `steading#${num}`,
          node_title: titles[(num - 20) % titles.length],
          node_number: num,
          generation: gen,
          status: outcome,
          worker_ref: workers[Math.floor(r() * workers.length)],
          branch: `mill/steading-${num}`,
          tier: quick ? "quick-fix" : "feature",
          workflow: wf,
          created_at: stepRuns[0]?.started_at ?? new Date(NOW - at * MIN).toISOString(),
          ended_at: new Date(NOW - ended * MIN).toISOString(),
          step_runs: stepRuns,
        }),
      );
    }
  }
  return out;
}

export const history: Run[] = generate();
