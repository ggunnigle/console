import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Status as NodeStatus } from "@/gen/skift/v1/skift_pb";
import { useTransports } from "@/routes/__root";
import { DEFAULT_STATUSES, statusOptions } from "@/services/mill/queries";
import { useConsoleRuns } from "@/services/runs";
import { explained, filterCards } from "@/components/runs/shared";
import { RunsFeed } from "@/components/runs/RunsFeed";
import { RunsTable } from "@/components/runs/RunsTable";
import { Filters, type Filter } from "@/components/runs/Filters";
import { UnitContext, UnitSwitch, type Unit } from "@/components/ui/unit";

// The runs index: what Status returns, composed with skift's node/gate
// facts, one card per run, grouped or sorted by what it needs. Everything
// else is the URL: the reserved filters (docs/domain-model.md §Addresses),
// the unit, and `show` (table vs. the feed default).
export const Route = createFileRoute("/runs/")({
  validateSearch: (s: Record<string, unknown>): Filter & { unit?: Unit; show?: "table" } => ({
    project: typeof s.project === "string" && s.project ? s.project : undefined,
    status: DEFAULT_STATUSES.find((v) => v === Number(s.status)),
    worker: typeof s.worker === "string" && s.worker ? s.worker : undefined,
    node: typeof s.node === "string" && s.node ? s.node : undefined,
    need: s.need === "person" ? "person" : undefined,
    unit: s.unit === "usd" ? "usd" : undefined,
    show: s.show === "table" ? "table" : undefined,
  }),
  component: RunsIndex,
});

function RunsIndex() {
  const { unit = "tokens", show, ...filter } = Route.useSearch();
  const { mill } = useTransports();
  const status = useQuery(statusOptions(mill, { statuses: filter.status ? [filter.status] : DEFAULT_STATUSES }));
  const summaries = status.data?.runs ?? [];
  const { runs, pending } = useConsoleRuns(summaries);
  const cards = runs.map((run) => ({ run, e: explained(run, summaries, run.node.status === NodeStatus.OPEN) }));
  const shown = filterCards(cards, filter);
  const loading = status.isPending || pending;

  return (
    <UnitContext.Provider value={unit}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 pt-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-semibold">Runs</h1>
            <span className="hidden text-xs text-faint sm:inline">what <span className="mono">Status</span> returns</span>
            <Link to="/runs/history" search={{}} className="ml-auto text-xs text-muted hover:text-text">history →</Link>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 pb-2">
            <span className="ml-auto"><UnitSwitch unit={unit} /></span>
            <div className="basis-full">
              <Filters filter={filter} runs={cards.map((c) => c.run)} needs={filterCards(cards, { ...filter, need: "person" }).length} statuses={DEFAULT_STATUSES} />
            </div>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          {loading && <p className="py-8 text-center text-sm text-faint">loading…</p>}
          {status.isError && <p className="py-8 text-center text-sm text-bad">could not load runs</p>}
          {!loading && status.isSuccess && shown.length === 0 && <p className="py-8 text-center text-sm text-faint">no runs match</p>}
          {!loading && status.isSuccess && shown.length > 0 && (show === "table" ? <RunsTable cards={shown} grouped /> : <RunsFeed cards={shown} />)}
        </div>
      </div>
    </UnitContext.Provider>
  );
}
