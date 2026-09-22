import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { StepKind, StepRunSchema, StepRunDetailSchema, StepRunStatus } from "@/gen/mill/v1/mill_pb";
import { fromMs } from "./time";
import { rounds, position } from "./rounds";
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
});
