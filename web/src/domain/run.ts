import type { Run, StepRunDetail, Workflow } from "@/gen/mill/v1/mill_pb";
import type { Node, Project } from "@/gen/dagger/v1/dagger_pb";

// The console's working shape for one run. mill.v1.Run carries none of the
// node's own facts (title, reference, vcs url) — those are dagger's, on Node
// and Project — so a screen that renders a run's header needs all four. A
// real read composes these from separate calls (mill's GetRunByNode/Inspect/
// GetWorkflow, dagger's GetNode/GetProject); this is the seam where that
// composition happens, so screens take one shape instead of five.
export interface ConsoleRun {
  run: Run;
  node: Node;
  project: Project;
  workflow: Workflow;
  stepRuns: StepRunDetail[];
}
