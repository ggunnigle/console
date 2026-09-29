import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import {
  EvidenceKind,
  EvidenceSchema,
  FindingSchema,
  FindingSeverity,
  ModelTotalsSchema,
  StepKind,
  StepRunSchema,
  StepRunDetailSchema,
  StepRunStatus,
  StepSchema,
  VerdictDecision,
  VerdictSchema,
  WorkflowSchema,
  type ModelTotals,
} from "@/gen/mill/v1/mill_pb";
import { fromMs } from "./time";
import { rounds, causeVerdict, blockingFindings, position, rerunnableSteps, tokens } from "./rounds";
import { workload } from "./testdata/workload";

const stepRunsOf = (runId: string) => workload.stepRunsByRun[runId] ?? [];

describe("rounds", () => {
  it("Run r-100 has two rounds", () => {
    const rs = rounds(stepRunsOf("r-100"));
    expect(rs).toHaveLength(2);
    expect(rs[0].live).toBe(false);
    expect(rs[1].live).toBe(true);
    expect(rs[1].cause?.stepRun?.stepName).toBe("review");
    expect(Number(rs[1].cause?.stepRun?.attempt)).toBe(1);
  });

  it("Run r-102, the rerun, is one round and is live", () => {
    const rs = rounds(stepRunsOf("r-102"));
    expect(rs).toHaveLength(1);
    expect(rs[0].live).toBe(true);
    expect(rs[0].steps.map((s) => s.stepRun?.stepName)).toEqual(["plan", "implement"]);
  });

  it("three retries with no verdict are one round", () => {
    const rs = rounds(stepRunsOf("r-103"));
    expect(rs).toHaveLength(1);
    expect(rs[0].steps.map((s) => s.stepRun?.id)).toEqual(["s-30", "s-31", "s-32"]);
  });

  it("a running step in a non-live round is flagged", () => {
    const opener = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, {
        id: "t-1",
        runId: "t-run",
        stepName: "implement",
        attempt: 1n,
        kind: StepKind.SKILL,
        status: StepRunStatus.RUNNING,
        startedAt: fromMs(0),
      }),
    });
    const opening = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, {
        id: "t-2",
        runId: "t-run",
        stepName: "implement",
        attempt: 2n,
        kind: StepKind.SKILL,
        status: StepRunStatus.RUNNING,
        feedbackFrom: "t-1",
        startedAt: fromMs(1000),
      }),
    });
    const rs = rounds([opener, opening]);
    expect(rs).toHaveLength(2);
    const stale = rs[0];
    expect(stale.live).toBe(false);
    expect(stale.steps.some((s) => s.stepRun?.status === StepRunStatus.RUNNING)).toBe(true);
  });

  it("tokens sums usd only over priced calls to a model, and flags it priced", () => {
    const step = (m: ModelTotals) => create(StepRunDetailSchema, { totals: [m] });
    const priced = create(ModelTotalsSchema, { model: "claude-opus-5", inputTokens: 100n, outputTokens: 20n, usd: 3, priced: true });
    const unpriced = create(ModelTotalsSchema, { model: "claude-opus-5", inputTokens: 50n, outputTokens: 10n, priced: false });
    const t = tokens([step(priced), step(unpriced)]);
    expect(t["claude-opus-5"]).toEqual({ in: 150, out: 30, cache: 0, usd: 3, priced: true });
  });

  it("causeVerdict and blockingFindings read a revise's verdict evidence", () => {
    const cause = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, { id: "v-1", runId: "v-run", stepName: "review", attempt: 1n, kind: StepKind.SKILL }),
      evidence: create(EvidenceSchema, {
        stepRunId: "v-1",
        kind: EvidenceKind.VERDICT,
        value: {
          case: "verdict",
          value: create(VerdictSchema, {
            decision: VerdictDecision.REVISE,
            findings: [
              create(FindingSchema, { criterion: "correctness", severity: FindingSeverity.BLOCKING, summary: "missing a closing section" }),
              create(FindingSchema, { criterion: "style", severity: FindingSeverity.NOTE, summary: "inconsistent heading case" }),
            ],
          }),
        },
      }),
    });
    const verdict = causeVerdict(cause);
    expect(verdict?.decision).toBe(VerdictDecision.REVISE);
    expect(blockingFindings(verdict).map((f) => f.criterion)).toEqual(["correctness"]);
  });

  it("causeVerdict is undefined for evidence of another kind, or none, without throwing", () => {
    const withExit = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, { id: "v-2", runId: "v-run", stepName: "check", attempt: 1n, kind: StepKind.CHECK }),
      evidence: create(EvidenceSchema, { stepRunId: "v-2", kind: EvidenceKind.COMMIT, value: { case: "commit", value: "abc123" } }),
    });
    const bare = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, { id: "v-3", runId: "v-run", stepName: "check", attempt: 1n, kind: StepKind.CHECK }),
    });
    for (const cause of [withExit, bare, undefined]) {
      const verdict = causeVerdict(cause);
      expect(verdict).toBeUndefined();
      expect(blockingFindings(verdict)).toEqual([]);
    }
  });

  it("position colours the live round and falls back for steps it has not reached", () => {
    const run = workload.runs.find((r) => r.run?.id === "r-102")!.run!;
    const workflow = workload.workflows[run.workflowId];
    const pos = position(workflow, stepRunsOf("r-102"));
    expect(pos.map((p) => [p.step, p.status])).toEqual([
      ["plan", "closed"],
      ["implement", "running"],
      ["review", "not_started"],
      ["check", "not_started"],
      ["merge", "not_started"],
    ]);
  });

  it("rerunnableSteps offers plan and implement for the live r-102 round", () => {
    const run = workload.runs.find((r) => r.run?.id === "r-102")!.run!;
    const workflow = workload.workflows[run.workflowId];
    const offered = rerunnableSteps(workflow, stepRunsOf("r-102"));
    expect(offered.map((p) => p.step)).toEqual(["plan", "implement"]);
  });

  it("excludes a step past the current one even though it has attempts from an earlier round", () => {
    const workflow = create(WorkflowSchema, {
      steps: [
        create(StepSchema, { name: "plan", kind: StepKind.SKILL }),
        create(StepSchema, { name: "implement", kind: StepKind.SKILL }),
        create(StepSchema, { name: "review", kind: StepKind.SKILL }),
      ],
    });
    const plan = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, { id: "u-1", runId: "u-run", stepName: "plan", attempt: 1n, kind: StepKind.SKILL, status: StepRunStatus.CLOSED, startedAt: fromMs(0) }),
    });
    const review = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, { id: "u-2", runId: "u-run", stepName: "review", attempt: 1n, kind: StepKind.GATE, status: StepRunStatus.CLOSED, startedAt: fromMs(1000) }),
    });
    const implementAgain = create(StepRunDetailSchema, {
      stepRun: create(StepRunSchema, { id: "u-3", runId: "u-run", stepName: "implement", attempt: 2n, kind: StepKind.SKILL, status: StepRunStatus.RUNNING, feedbackFrom: "u-2", startedAt: fromMs(2000) }),
    });
    const steps = [plan, review, implementAgain];
    // review is superseded (no attempt in the live round) but sits after
    // implement in the workflow, so it must not be offered even though the
    // ledger has an attempt for it.
    expect(position(workflow, steps).map((p) => [p.step, p.status])).toEqual([
      ["plan", "superseded"],
      ["implement", "running"],
      ["review", "superseded"],
    ]);
    expect(rerunnableSteps(workflow, steps).map((p) => p.step)).toEqual(["plan", "implement"]);
  });
});
