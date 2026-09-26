import { useQuery } from "@tanstack/react-query";
import { useTransports } from "@/routes/__root";
import { inspectOptions } from "@/services/mill/queries";
import { getNodeOptions, getProjectOptions, DAGGER_POLL_INTERVAL_MS } from "@/services/dagger/queries";
import { composeLiveRun, type LiveRun } from "@/domain/run";

// The run page's composition: mill's Inspect rides the global watch
// invalidation (services/mill/watch.ts) so it needs no poll of its own;
// dagger has no push channel yet, so its two queries poll explicitly, the
// same way Sidebar.tsx's reachability probe does. Returns undefined until
// mill's half (run + workflow) is known — a run still selecting has no
// workflow yet, and composeLiveRun has nothing to compose. See
// domain/run.test.ts for the composition's own behaviour; this hook is thin
// glue over it and is exercised by e2e/run-page.spec.ts against real
// services, per AGENTS.md's rule against mocked transports outside the
// watch hook's own unit test.
export function useConsoleRun(id: string): LiveRun | undefined {
  const { mill, dagger } = useTransports();
  const inspect = useQuery(inspectOptions(mill, id));
  const run = inspect.data?.summary?.run;
  const workflow = inspect.data?.workflow;
  const nodeRef = run?.nodeRef;

  const nodeQuery = useQuery({
    ...getNodeOptions(dagger, { node: nodeRef ?? "" }),
    enabled: !!nodeRef,
    refetchInterval: DAGGER_POLL_INTERVAL_MS,
  });
  const projectQuery = useQuery({
    ...getProjectOptions(dagger, { project: nodeRef?.split("#")[0] ?? "" }),
    enabled: !!nodeRef,
    refetchInterval: DAGGER_POLL_INTERVAL_MS,
  });

  if (!run || !workflow || !nodeRef) return undefined;

  return composeLiveRun(run, workflow, inspect.data?.steps ?? [], nodeRef, {
    node: nodeQuery.data?.node,
    project: projectQuery.data?.project,
    reachable: !nodeQuery.isError && !projectQuery.isError,
  });
}
