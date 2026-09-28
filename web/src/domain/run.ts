import { create } from "@bufbuild/protobuf";
import type { Run, RunSummary, StepRunDetail, Workflow } from "@/gen/mill/v1/mill_pb";
import { NodeSchema, ProjectSchema, type Node, type Project } from "@/gen/skift/v1/skift_pb";

// The console's working shape for one run. mill.v1.Run carries none of the
// node's own facts (title, reference, vcs url) — those are skift's, on Node
// and Project — so a screen that renders a run's header needs all four. A
// real read composes these from separate calls (mill's GetRunByNode/Inspect/
// GetWorkflow, skift's GetNode/GetProject); this is the seam where that
// composition happens, so screens take one shape instead of five.
export interface ConsoleRun {
  run: Run;
  node: Node;
  project: Project;
  workflow: Workflow;
  stepRuns: StepRunDetail[];
  // The gate Node run.gateNodeId resolves to, when one is set and skift has
  // resolved it (services/runs.ts's ListNodes call). Undefined covers "no
  // gate", "still loading", and "skift couldn't resolve it" alike —
  // components/runs/shared.tsx's explain() call falls back to the bare id.
  gate?: Node;
}

// The real run page's composed result: a ConsoleRun plus whether dagger
// answered. node/project are still always populated — a stub built from
// run.nodeRef when dagger is down — so every other ConsoleRun consumer keeps
// its existing contract; only screens that read daggerReachable degrade.
export interface LiveRun {
  run: ConsoleRun;
  daggerReachable: boolean;
}

// /runs/history's row: composed from ListRuns's RunSummary rather than
// Inspect's full StepRunDetail[], so it carries no stepRuns. Deliberately a
// separate type from ConsoleRun, not ConsoleRun with an optional stepRuns —
// every existing ConsoleRun consumer (the run page, the index) depends on
// stepRuns always being present.
export interface HistoryRun {
  run: Run;
  node: Node;
  project: Project;
  workflow: Workflow;
  summary: RunSummary;
}

export function findStepRun(r: ConsoleRun, id: string): StepRunDetail | undefined {
  return r.stepRuns.find((x) => x.stepRun?.id === id);
}

// A project stub carries no fields at all, so one instance covers every
// dagger-unreachable render; only the node stub varies, by nodeRef.
const EMPTY_PROJECT = create(ProjectSchema, {});

// Composes mill's half of a run (always present once Inspect resolves) with
// dagger's (node/project), which may be unreachable. When it is, node/project
// fall back to a stub built only from what mill already knows (the run's
// nodeRef) rather than surfacing `undefined` to every ConsoleRun consumer.
export function composeLiveRun(
  run: Run,
  workflow: Workflow,
  stepRuns: StepRunDetail[],
  nodeRef: string,
  dagger: { node?: Node; project?: Project; reachable: boolean },
): LiveRun {
  const node = dagger.reachable && dagger.node ? dagger.node : create(NodeSchema, { reference: nodeRef });
  const project = dagger.reachable && dagger.project ? dagger.project : EMPTY_PROJECT;
  return {
    run: { run, node, project, workflow, stepRuns },
    daggerReachable: dagger.reachable,
  };
}
