import { describe, expect, it } from "vitest";
import type { ConsoleRun, HistoryRun } from "./run";
import { byDay, byNode, outcome, stepRunsOf } from "./history";
import { workload } from "./testdata/workload";

const nodesById = new Map(workload.nodes.map((n) => [n.id, n]));

function historyRunOf(id: string): HistoryRun {
  const summary = workload.runs.find((r) => r.run?.id === id)!;
  const run = summary.run!;
  return {
    run,
    node: nodesById.get(run.nodeId)!,
    project: workload.project,
    workflow: workload.workflows[run.workflowId],
    summary,
  };
}

function consoleRunOf(id: string): ConsoleRun {
  const summary = workload.runs.find((r) => r.run?.id === id)!;
  const run = summary.run!;
  return {
    run,
    node: nodesById.get(run.nodeId)!,
    project: workload.project,
    workflow: workload.workflows[run.workflowId],
    stepRuns: workload.stepRunsByRun[id] ?? [],
  };
}

describe("outcome", () => {
  it("a done run: its rounds, no step named", () => {
    const o = outcome(historyRunOf("r-100").summary);
    expect(o.rounds).toBe(2);
    expect(o.step).toBeUndefined();
  });

  it("a failed run: the step it stopped at and the attempts it used", () => {
    const o = outcome(historyRunOf("r-107").summary);
    expect(o.step).toBe("implement");
    expect(o.attempts).toBe(1);
  });

  it("a run that has not ended: no step or attempts, even mid-round", () => {
    const o = outcome(historyRunOf("r-102").summary);
    expect(o.step).toBeUndefined();
    expect(o.attempts).toBeUndefined();
  });
});

describe("byDay", () => {
  it("groups ended runs by day, with correct done/failed tallies", () => {
    const ended = ["r-100", "r-101", "r-107"].map(historyRunOf);
    const days = byDay(ended);
    expect(days).toHaveLength(2);
    const allIds = days.flatMap((d) => d.runs.map((r) => r.run.id)).sort();
    expect(allIds).toEqual(["r-100", "r-101", "r-107"]);
    const failedDay = days.find((d) => d.runs.some((r) => r.run.id === "r-101"))!;
    expect(failedDay.failed).toBe(2);
    expect(failedDay.done).toBe(0);
    const doneDay = days.find((d) => d.runs.some((r) => r.run.id === "r-100"))!;
    expect(doneDay.done).toBe(1);
  });
});

describe("byNode", () => {
  it("keeps every generation of a node together, ascending, newest last", () => {
    const lineages = byNode(["r-101", "r-102"].map(historyRunOf));
    const widget3 = lineages.find((l) => l.nodeRef === "widgets#3")!;
    expect(widget3.generations.map((g) => g.run.id)).toEqual(["r-101", "r-102"]);
    expect(widget3.delivered).toBe(false);
  });
});

describe("stepRunsOf", () => {
  it("filters a run's step runs to one step name", () => {
    const run = consoleRunOf("r-103");
    expect(stepRunsOf(run, "implement").map((s) => s.stepRun?.id)).toEqual(["s-30", "s-31", "s-32"]);
  });
});
