import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { fromMs } from "@/domain/time";
import { findings as findingsOf } from "@/domain/funnel";
import { Funnel } from "@/components/workflows/Funnel";
import { cn } from "@/components/ui/cn";
import { UnitContext, UnitSwitch, type Unit } from "@/components/ui/unit";
import { useTransports } from "@/routes/__root";
import { useMillWatchState } from "@/services/mill/watch";
import { listWorkflowsOptions, costOptions, endedRunsOptions } from "@/services/mill/queries";

type Since = 7 | 14 | 30;

const ENDED_RUNS_LIMIT = 200;

// Workflows: every version the window's runs followed, and where those
// runs died. The unit here is the workflow version, which is why this is
// not a runs view: a regression shows up as one version's funnel, not as
// any run's story. Definitions and the funnel both come from mill's own
// rollups (ListWorkflows, ListRuns, Cost), joined client-side in
// domain/funnel.ts — never a per-version Inspect loop.
export const Route = createFileRoute("/workflows/")({
  validateSearch: (s: Record<string, unknown>): { since?: Since; unit?: Unit } => ({
    since: ([7, 30] as const).find((v) => v === Number(s.since)),
    unit: s.unit === "usd" ? "usd" : undefined,
  }),
  component: WorkflowsPage,
});

function WorkflowsPage() {
  const { since = 14, unit = "tokens" } = Route.useSearch();
  const transports = useTransports();
  const watch = useMillWatchState();
  const sinceTs = useMemo(() => fromMs(Date.now() - since * 86_400_000), [since]);

  const workflowsOptions = useMemo(() => listWorkflowsOptions(transports.mill, { allVersions: true }), [transports.mill]);
  const runsOptions = useMemo(
    () => endedRunsOptions(transports.mill, { endedAfter: sinceTs, limit: ENDED_RUNS_LIMIT }),
    [transports.mill, sinceTs],
  );
  const costQueryOptions = useMemo(() => costOptions(transports.mill, { since: sinceTs }), [transports.mill, sinceTs]);

  const workflowsQuery = useQuery({ ...workflowsOptions, enabled: watch.ready });
  const runsQuery = useQuery({ ...runsOptions, enabled: watch.ready });
  const costQuery = useQuery({ ...costQueryOptions, enabled: watch.ready });

  const error = workflowsQuery.error ?? runsQuery.error ?? costQuery.error;
  const data =
    workflowsQuery.data && runsQuery.data && costQuery.data
      ? { workflows: workflowsQuery.data, runs: runsQuery.data, cost: costQuery.data }
      : undefined;

  return (
    <UnitContext.Provider value={unit}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 pt-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-semibold">Workflows</h1>
            <span className="hidden text-xs text-faint sm:inline">each version the window's runs followed, and where they died</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 pb-2">
            <span className="flex items-center gap-1">
              {([7, 14, 30] as const).map((d) => (
                <Link
                  key={d}
                  to="/workflows"
                  search={(prev) => ({ ...prev, since: d === 14 ? undefined : d })}
                  className={cn("mono rounded-full border px-2 py-0.5 text-xs", since === d ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted hover:text-text")}
                >
                  {d}d
                </Link>
              ))}
            </span>
            <span className="ml-auto"><UnitSwitch unit={unit} /></span>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          {error ? (
            <p className="py-8 text-center text-sm text-bad">could not load: {error.message}</p>
          ) : !data ? (
            <p className="py-8 text-center text-sm text-faint">loading…</p>
          ) : (
            <Funnel
              workflows={data.workflows.workflows}
              findings={findingsOf(data.workflows)}
              runs={data.runs.runs}
              byWorkflow={data.cost.byWorkflow}
              byStep={data.cost.byStep}
            />
          )}
        </div>
      </div>
    </UnitContext.Provider>
  );
}
