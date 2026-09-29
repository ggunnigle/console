import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { RunSchema, RunStatus, RunSummarySchema, StepRunStatus } from "@/gen/mill/v1/mill_pb";
import { explain, firstOpenStep, toRunSummary } from "./explain";
import { workload } from "./testdata/workload";

const nodesById = new Map(workload.nodes.map((n) => [n.id, n]));

function explainRun(id: string) {
  const summary = workload.runs.find((r) => r.run?.id === id)!;
  const run = summary.run!;
  const workflow = workload.workflows[run.workflowId];
  const steps = workload.stepRunsByRun[id] ?? [];
  const gate = run.gateNodeId ? nodesById.get(run.gateNodeId) : undefined;
  const superseded = workload.runs.some((o) => o.run?.nodeRef === run.nodeRef && (o.run?.generation ?? 0n) > run.generation);
  return explain(summary, workflow, steps, gate, superseded);
}

// docs/domain-model.md §Explanation: mill's five cases plus the console's
// two, each pinned to a run in docs/paper-test/workload.json and checked
// against derive.py's own sentence in paper-test.test.ts.
describe("explain", () => {
  it("waiting: names the gate it filed", () => {
    const e = explainRun("r-104");
    expect(e.need).toBe("person");
    expect(e.waiting).toBe("a human to answer gate widgets#4");
    expect(e.gate?.reference).toBe("widgets#4");
  });

  it("parked, with a gate: names the park gate, not the run's own node", () => {
    const e = explainRun("r-108");
    expect(e.need).toBe("person");
    expect(e.waiting).toBe("a human to answer park gate widgets#12");
  });

  it("parked, with no gate: still needs a person, without naming one", () => {
    const e = explainRun("r-103");
    expect(e.need).toBe("person");
    expect(e.waiting).toBe("a human to resume or restart it");
    expect(e.gate).toBeUndefined();
  });

  it("selecting: waiting on a workflow", () => {
    const e = explainRun("r-105");
    expect(e.need).toBe("moving");
    expect(e.waiting).toBe("a workflow to be selected");
  });

  it("running, current step's latest attempt running: waiting on its evidence", () => {
    const e = explainRun("r-102");
    expect(e.need).toBe("moving");
    expect(e.step?.name).toBe("implement");
    expect(e.waiting).toBe("step implement to produce unspecified evidence");
  });

  it("running, otherwise: stalled, waiting on a worker to resume", () => {
    const e = explainRun("r-106");
    expect(e.need).toBe("stalled");
    expect(e.waiting).toBe("a worker to claim the node and resume at step implement");
  });

  it("stopped: no worker holds it, waiting on a worker to resume", () => {
    // r-106 with the status mill writes since its stopped status landed:
    // the same run, said plainly instead of inferred from an aborted
    // attempt under a status that still read running.
    const summary = workload.runs.find((r) => r.run?.id === "r-106")!;
    const run = create(RunSchema, { ...summary.run!, status: RunStatus.STOPPED });
    const stopped = create(RunSummarySchema, { ...summary, run });
    const e = explain(stopped, workload.workflows[run.workflowId], workload.stepRunsByRun["r-106"] ?? [], undefined, false);
    expect(e.need).toBe("stalled");
    expect(e.waiting).toBe("a worker to claim the node and resume at step implement");
  });

  it("failed, at the highest generation on a node still open: needs a person", () => {
    const e = explainRun("r-107");
    expect(e.need).toBe("person");
    expect(e.waiting).toBe("a person to rerun or abandon it");
  });

  it("failed, superseded by a later generation: ended, naming the generation that answered it", () => {
    const e = explainRun("r-101");
    expect(e.need).toBe("ended");
    expect(e.waiting).toBe("a later generation of widgets#3 answered it");
  });

  it("ended otherwise: nothing to say", () => {
    const e = explainRun("r-100");
    expect(e.need).toBe("ended");
    expect(e.waiting).toBe("");
  });
});

describe("toRunSummary", () => {
  it("a done run that was sent back once: rounds, last step, and every step run's totals", () => {
    const s = toRunSummary(workload.runs.find((r) => r.run?.id === "r-100")!.run!, workload.workflows["wf-code"], workload.stepRunsByRun["r-100"]);
    expect(s.rounds).toBe(2n);
    expect(s.lastStep).toBe("merge");
    expect(s.lastStepStatus).toBe(StepRunStatus.CLOSED);
    expect(s.totals.length).toBe(5);
  });

  it("a run still running: the running step is last, never sent back", () => {
    const s = toRunSummary(workload.runs.find((r) => r.run?.id === "r-102")!.run!, workload.workflows["wf-code"], workload.stepRunsByRun["r-102"]);
    expect(s.rounds).toBe(1n);
    expect(s.lastStep).toBe("implement");
    expect(s.lastStepStatus).toBe(StepRunStatus.RUNNING);
    expect(s.totals.length).toBe(2);
  });

  it("a failed run: the step it died at is last, with its failed status", () => {
    const s = toRunSummary(workload.runs.find((r) => r.run?.id === "r-107")!.run!, workload.workflows["wf-code"], workload.stepRunsByRun["r-107"]);
    expect(s.rounds).toBe(1n);
    expect(s.lastStep).toBe("implement");
    expect(s.lastStepStatus).toBe(StepRunStatus.FAILED);
  });
});

describe("firstOpenStep", () => {
  it("is the running step, not the closed ones before it", () => {
    const open = firstOpenStep(workload.workflows["wf-code"], workload.stepRunsByRun["r-102"]);
    expect(open?.step.name).toBe("implement");
    expect(open?.attempts).toBe(1);
  });

  it("is undefined once every step has closed", () => {
    const open = firstOpenStep(workload.workflows["wf-code"], workload.stepRunsByRun["r-100"]);
    expect(open).toBeUndefined();
  });
});
