import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { RunSchema, RunStatus, RunSummarySchema, type RunSummary } from "@/gen/mill/v1/mill_pb";
import { UndecodableWorkflowSchema } from "@/gen/mill/v1/store_pb";
import { AssigneeKind, NodeSchema, Status, type Node } from "@/gen/dagger/v1/dagger_pb";
import { fromMs } from "./time";
import { attention } from "./attention";
import { workload } from "./testdata/workload";

describe("attention", () => {
  it("the inbox holds widgets#4 and r-103 and nothing for r-101", () => {
    const items = attention(workload.nodes, workload.runs, []);
    expect(items.find((i) => i.kind === "gate" && i.id === "n-4")).toBeDefined();
    expect(items.find((i) => i.kind === "parked" && i.id === "r-103")).toBeDefined();
    expect(items.find((i) => i.id === "r-101")).toBeUndefined();
  });

  it("a parked run with no gate still reaches the inbox", () => {
    const r103 = workload.runs.find((r) => r.run?.id === "r-103")!.run!;
    expect(r103.gateNodeId).toBe("");
    const items = attention(workload.nodes, workload.runs, []);
    expect(items.some((i) => i.kind === "parked" && i.id === "r-103")).toBe(true);
  });

  it("sorts gate, then parked, then failed, then finding, each oldest first", () => {
    const node = (id: string, createdMs: number): Node =>
      create(NodeSchema, { id, assigneeKind: AssigneeKind.USER, ready: true, createdAt: fromMs(createdMs), status: Status.OPEN });
    const gateA = node("gate-a", 5000);
    const gateB = node("gate-b", 1000);

    const failedNode = create(NodeSchema, { id: "node-failed", status: Status.OPEN });

    const run = (id: string, nodeRef: string, nodeId: string, status: RunStatus, createdMs: number, generation = 1n): RunSummary =>
      create(RunSummarySchema, {
        run: create(RunSchema, { id, nodeId, nodeRef, status, generation, createdAt: fromMs(createdMs) }),
      });
    const parked1 = run("run-parked-1", "x#1", "node-parked-1", RunStatus.PARKED, 3000);
    const parked2 = run("run-parked-2", "x#2", "node-parked-2", RunStatus.PARKED, 2000);
    const failed1 = run("run-failed-1", "x#3", "node-failed", RunStatus.FAILED, 4000);

    const findingA = create(UndecodableWorkflowSchema, { workflowId: "wf-a" });
    const findingB = create(UndecodableWorkflowSchema, { workflowId: "wf-b" });

    const items = attention([gateA, gateB, failedNode], [parked1, parked2, failed1], [findingA, findingB]);
    expect(items.map((i) => i.id)).toEqual(["gate-b", "gate-a", "run-parked-2", "run-parked-1", "run-failed-1", "wf-a", "wf-b"]);
  });
});
