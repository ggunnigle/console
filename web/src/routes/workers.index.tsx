import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTransports } from "@/routes/__root";
import { statusOptions } from "@/services/mill/queries";
import { useConsoleRuns } from "@/services/runs";
import { WorkerLanes } from "@/components/workers/WorkerLanes";
import { UnitContext, UnitSwitch, type Unit } from "@/components/ui/unit";

// Workers: which worker holds which node right now. What is known about a
// worker is what it wrote on runs (docs/domain-model.md §Worker), so the
// lanes are derived from live Status, and a worker holding nothing is a
// fact mill does not yet serve.
export const Route = createFileRoute("/workers/")({
  validateSearch: (s: Record<string, unknown>): { unit?: Unit } => ({
    unit: s.unit === "usd" ? "usd" : undefined,
  }),
  component: WorkersPage,
});

function WorkersPage() {
  const { unit = "tokens" } = Route.useSearch();
  const { mill } = useTransports();
  const status = useQuery(statusOptions(mill, {}));
  const summaries = status.data?.runs ?? [];
  const { runs, pending } = useConsoleRuns(summaries);
  const loading = status.isPending || pending;

  return (
    <UnitContext.Provider value={unit}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 py-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-semibold">Workers</h1>
            <span className="text-xs text-faint">what each worker holds, from the <span className="mono">worker_ref</span> on live runs; an idle worker is a fact mill does not yet serve</span>
            <span className="ml-auto"><UnitSwitch unit={unit} /></span>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          {loading && <p className="py-8 text-center text-sm text-faint">loading…</p>}
          {status.isError && <p className="py-8 text-center text-sm text-bad">could not load workers</p>}
          {!loading && status.isSuccess && <WorkerLanes runs={runs} />}
        </div>
      </div>
    </UnitContext.Provider>
  );
}
