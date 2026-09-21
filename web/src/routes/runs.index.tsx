import { createFileRoute, Link } from "@tanstack/react-router";
import { fleet } from "@/fake/fleet";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { RunsTable } from "@/components/runs/RunsTable";
import { RunsFeed } from "@/components/runs/RunsFeed";
import { explained } from "@/components/runs/shared";
import { cn } from "@/components/ui/cn";
import { UnitContext, UnitSwitch, type Unit } from "@/components/ui/unit";
import { Filters, type Filter } from "@/components/runs/Filters";

type Show = "feed" | "table";
const statuses: RunStatus[] = [
  RunStatus.SELECTING,
  RunStatus.RUNNING,
  RunStatus.WAITING,
  RunStatus.PARKED,
  RunStatus.DONE,
  RunStatus.FAILED,
  RunStatus.ABANDONED,
];

// The runs index: what Status returns, sorted by what each run needs. The
// feed is the default because it leads with the sentence; the table is the
// same facts at a density for a floor with many runs. Both read one
// derivation. Everything else is the URL: the reserved filters
// (docs/domain-model.md §Addresses), the derived need, and the unit.
export const Route = createFileRoute("/runs/")({
  validateSearch: (s: Record<string, unknown>): Filter & { show?: Show; unit?: Unit } => ({
    show: s.show === "table" ? "table" : undefined,
    project: typeof s.project === "string" && s.project ? s.project : undefined,
    status: statuses.find((v) => v === Number(s.status)),
    worker: typeof s.worker === "string" && s.worker ? s.worker : undefined,
    node: typeof s.node === "string" && s.node ? s.node : undefined,
    need: s.need === "person" ? "person" : undefined,
    unit: s.unit === "usd" ? "usd" : undefined,
  }),
  component: RunsIndex,
});

const keep = (f: Filter) => (r: ConsoleRun) =>
  (!f.project || r.project.slug === f.project) &&
  (!f.status || r.run.status === f.status) &&
  (!f.worker || r.run.workerRef === f.worker) &&
  (!f.node || r.node.reference === f.node) &&
  (!f.need || explained(r).need === "person");

function RunsIndex() {
  const { show = "feed", unit = "tokens", ...filter } = Route.useSearch();
  const shown = fleet.filter(keep(filter));
  // The chip counts what the chip would show, over the same pool the list reads.
  const needs = fleet.filter(keep({ ...filter, need: "person" })).length;

  return (
    <UnitContext.Provider value={unit}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 pt-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-semibold">Runs</h1>
            <span className="hidden text-xs text-faint sm:inline">what <span className="mono">Status</span> returns, sorted by what each run needs</span>
            <Link to="/runs/history" search={{}} className="ml-auto text-xs text-muted hover:text-text">history →</Link>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 pb-2">
            <div role="tablist" data-testid="index-view" className="flex rounded-md border border-border p-0.5 text-xs">
              {(["feed", "table"] as const).map((v) => (
                <Link
                  key={v}
                  to="/runs"
                  search={(prev) => ({ ...prev, show: v === "feed" ? undefined : v })}
                  role="tab"
                  aria-selected={show === v}
                  className={cn("rounded-sm px-2.5 py-1 capitalize", show === v ? "bg-surface-3 text-text" : "text-muted hover:text-text")}
                >
                  {v}
                </Link>
              ))}
            </div>
            <span className="ml-auto"><UnitSwitch unit={unit} /></span>
            <div className="basis-full">
              <Filters filter={filter} runs={fleet} needs={needs} statuses={statuses.filter((s) => s !== RunStatus.DONE && s !== RunStatus.ABANDONED)} />
            </div>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          {shown.length === 0 && <p className="py-8 text-center text-sm text-faint">no runs match</p>}
          {shown.length > 0 && show === "feed" && <RunsFeed runs={shown} />}
          {shown.length > 0 && show === "table" && <RunsTable runs={shown} grouped />}
        </div>
      </div>
    </UnitContext.Provider>
  );
}
