import { createFileRoute, Link } from "@tanstack/react-router";
import { runs as everyRun } from "@/fake/fleet";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { toMs } from "@/domain/time";
import { RunsHistory } from "@/components/runs/RunsHistory";
import { Filters, type Filter } from "@/components/runs/Filters";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";
import { UnitContext, UnitSwitch, type Unit } from "@/components/ui/unit";

type Since = 7 | 14 | 30;
const PAGE = 25;
const ended: RunStatus[] = [RunStatus.DONE, RunStatus.FAILED, RunStatus.ABANDONED];

// Ended runs: a different source (ListRuns, filed against mill), a
// different vocabulary (outcomes, not needs) and a window, so a different
// address. The day strip scrubs the window; the list pages as ListRuns
// will, with the page size in the URL so a shared link shows the same
// rows.
export const Route = createFileRoute("/runs/history")({
  validateSearch: (s: Record<string, unknown>): Filter & { since?: Since; day?: string; group?: "node"; limit?: number; unit?: Unit } => ({
    since: ([7, 30] as const).find((v) => v === Number(s.since)),
    day: typeof s.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.day) ? s.day : undefined,
    group: s.group === "node" ? "node" : undefined,
    limit: Number.isInteger(Number(s.limit)) && Number(s.limit) > PAGE ? Number(s.limit) : undefined,
    project: typeof s.project === "string" && s.project ? s.project : undefined,
    status: ended.find((v) => v === Number(s.status)),
    worker: typeof s.worker === "string" && s.worker ? s.worker : undefined,
    node: typeof s.node === "string" && s.node ? s.node : undefined,
    need: undefined,
    unit: s.unit === "usd" ? "usd" : undefined,
  }),
  component: HistoryPage,
});

const keep = (f: Filter) => (r: ConsoleRun) =>
  (!f.project || r.project.slug === f.project) &&
  (!f.status || r.run.status === f.status) &&
  (!f.worker || r.run.workerRef === f.worker) &&
  (!f.node || r.node.reference === f.node);

function HistoryPage() {
  const { since = 14, day, group, limit = PAGE, unit = "tokens", ...filter } = Route.useSearch();
  const window = NOW - since * 86_400_000;
  const pool = Object.values(everyRun).filter((r) => r.run.endedAt && toMs(r.run.endedAt) >= window && ended.includes(r.run.status));
  const shown = pool.filter(keep(filter));

  return (
    <UnitContext.Provider value={unit}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 pt-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-semibold"><Link to="/runs" search={{}} className="text-muted hover:text-text">Runs</Link> <span className="text-faint">/</span> History</h1>
            <span className="hidden text-xs text-faint sm:inline">ended runs from <span className="mono">ListRuns</span>, filed against mill; generated here until it lands</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 pb-2">
            <div role="tablist" className="flex rounded-md border border-border p-0.5 text-xs">
              {([undefined, "node"] as const).map((g) => (
                <Link
                  key={g ?? "day"}
                  to="/runs/history"
                  search={(prev) => ({ ...prev, group: g })}
                  role="tab"
                  aria-selected={group === g}
                  className={cn("rounded-sm px-2.5 py-1", group === g ? "bg-surface-3 text-text" : "text-muted hover:text-text")}
                >
                  by {g ?? "day"}
                </Link>
              ))}
            </div>
            <span className="flex items-center gap-1">
              {([7, 14, 30] as const).map((d) => (
                <Link
                  key={d}
                  to="/runs/history"
                  search={(prev) => ({ ...prev, since: d === 14 ? undefined : d, day: undefined, limit: undefined })}
                  className={cn("mono rounded-full border px-2 py-0.5 text-xs", since === d ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted hover:text-text")}
                >
                  {d}d
                </Link>
              ))}
            </span>
            <span className="ml-auto"><UnitSwitch unit={unit} /></span>
            <div className="basis-full">
              <Filters filter={filter} runs={pool} statuses={ended} />
            </div>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          <RunsHistory runs={shown} days={since} group={group === "node" ? "node" : "day"} day={day} limit={limit} pageSize={PAGE} />
        </div>
      </div>
    </UnitContext.Provider>
  );
}
