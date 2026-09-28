// A fortnight of ended runs, generated from a fixed seed so every reload
// tells the same story: nodes delivered first time, nodes that failed and
// were rerun as a later generation, a workflow version that regressed, and
// a step that eats most of the retries. This is what `ListRuns` will page
// through once it lands.
import { create } from "@bufbuild/protobuf";
import {
  EvidenceKind,
  RunStatus,
  StepKind,
  StepRunStatus,
  Tier,
  VerdictDecision,
  FindingSeverity,
  WorkflowSchema,
  type Step,
  type StepRunDetail,
  type Workflow,
} from "@/gen/mill/v1/mill_pb";
import { ExitReason } from "@/gen/harness/v1/harness_pb";
import type { ConsoleRun } from "@/domain/run";
import { feature, NOW } from "./scripted-run";
import { build, mk, type Row } from "./synth";
import {
  type AttemptInput,
  artifactEvidence,
  commitEvidence,
  exit,
  exitEvidence,
  finding,
  gateEvidence,
  statusEvidence,
  step,
  urlEvidence,
  verdictEvidence,
  workflow,
} from "./build";

export const quickfix: Workflow = workflow({
  name: "quick-fix",
  version: "a91c33e0d2b7",
  steps: [
    step({ name: "toolchain", kind: StepKind.PREPARATORY, evidence: EvidenceKind.EXIT, retries: 0 }),
    step({
      name: "gather-context",
      kind: StepKind.SKILL,
      session: "implement",
      skillName: "quick-fix/gather-context",
      evidence: EvidenceKind.ARTIFACT,
      retries: 2,
      model: "sonnet",
      effort: "medium",
    }),
    step({
      name: "implement",
      kind: StepKind.SKILL,
      session: "implement",
      skillName: "quick-fix/implement",
      evidence: EvidenceKind.ARTIFACT,
      retries: 2,
      model: "sonnet",
      effort: "high",
    }),
    step({
      name: "commit",
      kind: StepKind.SKILL,
      session: "implement",
      skillName: "quick-fix/commit",
      evidence: EvidenceKind.COMMIT,
      retries: 2,
      model: "sonnet",
      effort: "medium",
    }),
    step({
      name: "clean-tree",
      kind: StepKind.CHECK,
      evidence: EvidenceKind.EXIT,
      onFailureTarget: "implement",
      retries: 3,
    }),
    step({
      name: "pr",
      kind: StepKind.SKILL,
      session: "implement",
      skillName: "quick-fix/pr",
      evidence: EvidenceKind.URL,
      retries: 2,
      model: "sonnet",
      effort: "medium",
    }),
    step({
      name: "review",
      kind: StepKind.SKILL,
      session: "review",
      skillName: "review",
      evidence: EvidenceKind.VERDICT,
      onFailureTarget: "implement",
      retries: 2,
      model: "opus",
      effort: "high",
    }),
    step({ name: "merge", kind: StepKind.GATE, evidence: EvidenceKind.STATUS, retries: 1 }),
  ],
});

// An older feature workflow version that shipped a worse review-plan skill
// for two days, so the "by workflow version" comparison has a story.
const featureOld: Workflow = create(WorkflowSchema, { ...feature, version: "0c4d19e7b3a5" });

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
  const dur = (s: Step) => {
    if (s.kind === StepKind.PREPARATORY) return 1;
    if (s.kind === StepKind.CHECK) return 0.1;
    if (s.kind === StepKind.GATE) return s.name === "merge" ? 5 + r() * 35 : 0.2;
    if (s.name === "implement") return 12 + r() * 20;
    return 3 + r() * 8;
  };
  const idOf = (i: number) => `%%-${String(i + 1).padStart(2, "0")}`;
  const closedEvidence = (s: Step): Partial<AttemptInput> => {
    switch (s.evidence) {
      case EvidenceKind.EXIT:
        return { exit: exit(0), evidence: exitEvidence(0) };
      case EvidenceKind.ARTIFACT:
        return { exit: exit(0), evidence: artifactEvidence(`sha256:${Math.floor(r() * 0xffff).toString(16).padStart(4, "0")}…`) };
      case EvidenceKind.COMMIT:
        return { exit: exit(0), evidence: commitEvidence(Math.floor(r() * 0xfffffff).toString(16).padStart(7, "0")) };
      case EvidenceKind.URL:
        return { exit: exit(0), evidence: urlEvidence(`https://github.com/steading-ai/steading/pull/${pr}`) };
      case EvidenceKind.VERDICT:
        return { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) };
      case EvidenceKind.GATE:
        return { autoApproved: true, evidence: gateEvidence("auto") };
      case EvidenceKind.STATUS:
        return { evidence: statusEvidence("merged") };
      default:
        return {};
    }
  };
  const findings = (crit: string, text: string) => [finding(crit, FindingSeverity.BLOCKING, text)];
  const push = (s: Step, status: StepRunStatus, extra: Partial<AttemptInput> = {}) => {
    attempts[s.name] = (attempts[s.name] ?? 0) + 1;
    const d = dur(s);
    rows.push([s.name, attempts[s.name], status, t, t - d, extra]);
    t -= d + r() * 0.5;
    return rows.length - 1;
  };

  let i = 0;
  const steps = wf.steps;
  const stepByName = (name: string) => steps.find((s) => s.name === name)!;
  // Walk until the failing step, or the end.
  for (; i < steps.length; i++) {
    const s = steps[i];
    if (plan.outcome === "abandoned" && i === Math.floor(steps.length / 2)) {
      // A human cancelled cleanly: harness.v1.ExitReason.CANCELLED.
      push(s, StepRunStatus.ABORTED, { exit: exit(137, ExitReason.CANCELLED) });
      return { rows, ended: t };
    }
    if (plan.outcome === "failed" && s.name === plan.failAt) break;
    if (plan.revise && s.name === "review") {
      // One revise round: the verdict, then implement onward again.
      const verdict = push(s, StepRunStatus.CLOSED, {
        exit: exit(0),
        evidence: verdictEvidence(VerdictDecision.REVISE, findings("AC-3", "The empty state is not covered by a scenario.")),
      });
      const from = steps.findIndex((x) => x.name === "implement");
      for (let j = from; j < i; j++) {
        push(steps[j], StepRunStatus.CLOSED, { ...closedEvidence(steps[j]), ...(j === from ? { feedbackFrom: idOf(verdict) } : {}) });
      }
      push(s, StepRunStatus.CLOSED, closedEvidence(s));
      continue;
    }
    push(s, StepRunStatus.CLOSED, closedEvidence(s));
  }
  if (plan.outcome === "failed" && plan.failAt) {
    const s = stepByName(plan.failAt);
    const n = s.retries + 1;
    for (let k = 0; k < n; k++) {
      const last = k === n - 1;
      if (s.evidence === EvidenceKind.VERDICT) {
        const v = push(s, last ? StepRunStatus.FAILED : StepRunStatus.CLOSED, {
          exit: exit(0),
          evidence: verdictEvidence(
            VerdictDecision.REVISE,
            findings("AC-1", k === 0 ? "The plan does not say where the fact comes from." : "Still unsourced; the derivation is asserted, not shown."),
          ),
        });
        if (!last) {
          const revised = s.name === "review-plan" ? "plan" : "implement";
          push(stepByName(revised), StepRunStatus.CLOSED, { ...closedEvidence(stepByName(revised)), feedbackFrom: idOf(v) });
        }
      } else if (s.evidence === EvidenceKind.EXIT) {
        push(s, StepRunStatus.FAILED, { exit: exit(1), evidence: exitEvidence(1, " M web/src/routeTree.gen.ts") });
      } else {
        // The status alone is the whole story: harness.v1.ExitReason.UNSPECIFIED.
        push(s, StepRunStatus.FAILED, { exit: exit(1) });
      }
    }
  }
  return { rows, ended: t };
}

function generate(): ConsoleRun[] {
  const r = rng(20260920);
  const out: ConsoleRun[] = [];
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
      const stepRuns: StepRunDetail[] = build(
        id,
        rows.map((row) => [row[0], row[1], row[2], row[3], row[4], row[5] ? JSON.parse(JSON.stringify(row[5]).replaceAll("%%", id.slice(-4))) : undefined]),
        wf,
        0.6 + r() * 0.8,
      );
      lastOutcome[num] = { gen, failed: outcome !== "done" };
      const status = outcome === "done" ? RunStatus.DONE : outcome === "failed" ? RunStatus.FAILED : RunStatus.ABANDONED;
      const startedAtMs = stepRuns[0]?.stepRun?.startedAt ? Number(stepRuns[0].stepRun.startedAt.seconds) * 1000 : NOW - at * MIN;
      out.push(
        mk({
          id,
          nodeRef: `steading#${num}`,
          nodeTitle: titles[(num - 20) % titles.length],
          nodeNumber: num,
          generation: gen,
          status,
          workerRef: workers[Math.floor(r() * workers.length)],
          branch: `mill/steading-${num}`,
          tier: quick ? Tier.QUICK_FIX : Tier.FEATURE,
          workflow: wf,
          createdAtMs: startedAtMs,
          endedAtMs: NOW - ended * MIN,
          stepRuns,
        }),
      );
    }
  }
  return out;
}

export const history: ConsoleRun[] = generate();
