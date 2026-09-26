import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { NodeSchema, ProjectSchema } from "@/gen/dagger/v1/dagger_pb";
import { composeLiveRun } from "./run";
import { workload } from "./testdata/workload";

const summary = workload.runs.find((r) => r.run?.id === "r-100")!;
const run = summary.run!;
const workflow = workload.workflows[run.workflowId];
const stepRuns = workload.stepRunsByRun["r-100"] ?? [];
const nodeRef = "steading#12";

describe("composeLiveRun", () => {
  it("composes the real node and project when dagger is reachable", () => {
    const node = create(NodeSchema, { reference: nodeRef, title: "Real title" });
    const project = create(ProjectSchema, { slug: "steading" });
    const live = composeLiveRun(run, workflow, stepRuns, nodeRef, { node, project, reachable: true });
    expect(live.daggerReachable).toBe(true);
    expect(live.run.node).toBe(node);
    expect(live.run.project).toBe(project);
  });

  it("falls back to a stub node/project when dagger is unreachable, never omitting them", () => {
    const live = composeLiveRun(run, workflow, stepRuns, nodeRef, { reachable: false });
    expect(live.daggerReachable).toBe(false);
    expect(live.run.node.reference).toBe(nodeRef);
    expect(live.run.project.slug).toBe("");
  });

  it("falls back even if dagger data arrived but is flagged unreachable", () => {
    const node = create(NodeSchema, { reference: nodeRef, title: "Stale" });
    const project = create(ProjectSchema, { slug: "stale" });
    const live = composeLiveRun(run, workflow, stepRuns, nodeRef, { node, project, reachable: false });
    expect(live.daggerReachable).toBe(false);
    expect(live.run.node.title).toBe("");
    expect(live.run.project.slug).toBe("");
  });
});
