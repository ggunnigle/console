import { useQueries } from "@tanstack/react-query";
import { create } from "@bufbuild/protobuf";
import type { RunSummary } from "@/gen/mill/v1/mill_pb";
import { NodeSchema, ProjectSchema } from "@/gen/skift/v1/skift_pb";
import type { HistoryRun } from "@/domain/run";
import { useTransports } from "@/routes/__root";
import { getWorkflowOptions } from "@/services/mill/queries";
import { getNodeOptions } from "@/services/skift/queries";

// /runs/history's page composition: one GetWorkflow per distinct workflow
// id (not Inspect per row — RunSummary already carries everything Inspect
// would add beyond the workflow itself) and one GetNode per distinct
// node_ref, fanned with useQueries the same way services/runs.ts's
// useConsoleRuns fans Inspect/GetNode. Gets no unit test of its own, same
// precedent as useConsoleRuns (AGENTS.md reserves a mocked transport for
// watch.ts's own test); proven by e2e/runs-history.spec.ts against real
// services.
export function useHistoryRuns(summaries: RunSummary[]): { runs: HistoryRun[]; pending: boolean } {
  const { mill, skift } = useTransports();

  const workflowIds = [...new Set(summaries.map((s) => s.run?.workflowId ?? "").filter(Boolean))];
  const workflows = useQueries({
    queries: workflowIds.map((id) => getWorkflowOptions(mill, { id })),
  });
  const workflowById = new Map(workflowIds.map((id, i) => [id, workflows[i]]));

  // Every row here is already ended, so unlike services/runs.ts's live index
  // there is nothing for a node to change into while the page is open — one
  // fetch per ref, no poll.
  const nodeRefs = [...new Set(summaries.map((s) => s.run?.nodeRef ?? "").filter(Boolean))];
  const nodes = useQueries({
    queries: nodeRefs.map((ref) => getNodeOptions(skift, { node: ref })),
  });
  const nodeByRef = new Map(nodeRefs.map((ref, i) => [ref, nodes[i]]));

  const runs: HistoryRun[] = [];
  let pending = false;
  for (const summary of summaries) {
    const run = summary.run;
    if (!run) continue;
    const wq = workflowById.get(run.workflowId);
    if (wq?.isPending) pending = true;
    const workflow = wq?.data?.workflow;
    if (!workflow) continue;

    const node = nodeByRef.get(run.nodeRef)?.data?.node ?? create(NodeSchema, { reference: run.nodeRef });
    const project = create(ProjectSchema, { slug: run.nodeRef.split("#")[0] });

    runs.push({ run, node, project, workflow, summary });
  }

  return { runs, pending };
}
