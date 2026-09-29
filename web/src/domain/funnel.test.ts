import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import {
  RunStatus,
  StepKind,
  RunSchema,
  RunSummarySchema,
  StepSchema,
  StepCountsSchema,
  WorkflowSchema,
  CostBucketSchema,
  ModelTotalsSchema,
  type ModelTotals,
  type Run,
  type Step,
} from "@/gen/mill/v1/mill_pb";
import { ListWorkflowsResponseSchema, UndecodableWorkflowSchema } from "@/gen/mill/v1/store_pb";
import { fromMs } from "./time";
import { findings, stepStats, versionStats } from "./funnel";

const steps = (...names: string[]): Step[] => names.map((name) => create(StepSchema, { name, kind: StepKind.SKILL }));

const workflow = (id: string, version: string, stepNames: string[]) =>
  create(WorkflowSchema, { id, name: "scripted-feature", version, steps: steps(...stepNames) });

const run = (id: string, workflowId: string, status: RunStatus, createdAtMs: number, endedAtMs: number): Run =>
  create(RunSchema, { id, workflowId, status, createdAt: fromMs(createdAtMs), endedAt: fromMs(endedAtMs) });

const runSummary = (r: Run) => create(RunSummarySchema, { run: r });

const stepBucket = (key: string, died: number, reached = 1, totals: ModelTotals[] = []) =>
  create(CostBucketSchema, { key, counts: create(StepCountsSchema, { reached: BigInt(reached), died: BigInt(died) }), totals });

describe("stepStats", () => {
  it("reads reached/died/retried/revises off the matching by_step bucket", () => {
    const wf = workflow("wf-1", "aaaaaaaaaaaabbbbbbbbbbbbcccccccccccc", ["plan", "review"]);
    const buckets = [stepBucket("scripted-feature@aaaaaaaaaaaa/review", 1)];
    const stats = stepStats(wf, buckets);
    expect(stats).toEqual([
      { name: "plan", kind: StepKind.SKILL, reached: 0, died: 0, retried: 0, revises: 0, tokens: 0, usd: undefined },
      { name: "review", kind: StepKind.SKILL, reached: 1, died: 1, retried: 0, revises: 0, tokens: 0, usd: undefined },
    ]);
  });

  it("carries usd from priced totals on the bucket, undefined when none are priced", () => {
    const wf = workflow("wf-1", "aaaaaaaaaaaabbbbbbbbbbbbcccccccccccc", ["plan"]);
    const priced = create(ModelTotalsSchema, { model: "claude-opus-5", usd: 3.5, priced: true });
    const buckets = [stepBucket("scripted-feature@aaaaaaaaaaaa/plan", 0, 1, [priced])];
    expect(stepStats(wf, buckets)[0].usd).toBe(3.5);
  });
});

describe("versionStats", () => {
  it("a version regressed: the older version's runs mostly die at review-plan, the newer's do not", () => {
    const older = workflow("wf-old", "aaaaaaaaaaaabbbbbbbbbbbbcccccccccccc", ["plan", "review-plan", "implement"]);
    const newer = workflow("wf-new", "111111111111bbbbbbbbbbbbcccccccccccc", ["plan", "review-plan", "implement"]);

    const runs = [
      runSummary(run("r1", "wf-old", RunStatus.DONE, 0, 1000)),
      runSummary(run("r2", "wf-old", RunStatus.FAILED, 0, 2000)),
      runSummary(run("r3", "wf-old", RunStatus.FAILED, 0, 3000)),
      runSummary(run("r4", "wf-old", RunStatus.FAILED, 0, 4000)),
      runSummary(run("r5", "wf-new", RunStatus.DONE, 0, 1500)),
    ];

    const byStep = [
      stepBucket("scripted-feature@aaaaaaaaaaaa/review-plan", 3, 4),
      stepBucket("scripted-feature@111111111111/review-plan", 0, 1),
    ];

    const stats = versionStats([older, newer], runs, [], byStep);

    const oldStats = stats.find((s) => s.workflow.id === "wf-old")!;
    const newStats = stats.find((s) => s.workflow.id === "wf-new")!;

    expect(oldStats.runs).toBe(4);
    expect(oldStats.delivered).toBe(1);
    expect(oldStats.diesAt).toBe("review-plan");

    expect(newStats.runs).toBe(1);
    expect(newStats.delivered).toBe(1);
    expect(newStats.diesAt).toBe("—");
  });

  it("carries tokens from the matching by_workflow bucket, zero when none matches", () => {
    const wf = workflow("wf-1", "aaaaaaaaaaaabbbbbbbbbbbbcccccccccccc", ["plan"]);
    const byWorkflow = [create(CostBucketSchema, { key: "scripted-feature@aaaaaaaaaaaa" })];
    const stats = versionStats([wf], [], byWorkflow, []);
    expect(stats[0].tokens).toBe(0);
    expect(stats[0].usd).toBeUndefined();
  });

  it("carries usd from a priced by_workflow bucket", () => {
    const wf = workflow("wf-1", "aaaaaaaaaaaabbbbbbbbbbbbcccccccccccc", ["plan"]);
    const priced = create(ModelTotalsSchema, { model: "claude-opus-5", usd: 7, priced: true });
    const byWorkflow = [create(CostBucketSchema, { key: "scripted-feature@aaaaaaaaaaaa", totals: [priced] })];
    const stats = versionStats([wf], [], byWorkflow, []);
    expect(stats[0].usd).toBe(7);
  });
});

describe("findings", () => {
  it("maps UndecodableWorkflow rows to workflowId/field/detail", () => {
    const response = create(ListWorkflowsResponseSchema, {
      findings: [create(UndecodableWorkflowSchema, { workflowId: "wf-9", field: "steps[2].check", detail: "unknown enum value 7" })],
    });
    expect(findings(response)).toEqual([{ workflowId: "wf-9", field: "steps[2].check", detail: "unknown enum value 7" }]);
  });
});
