import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import { fromMs } from "@/domain/time";
import { dayTotals } from "@/domain/history";
import { useTransports } from "@/routes/__root";
import { endedRunsOptions } from "@/services/mill/queries";
import { useHistoryRuns } from "@/services/runs-history";
import { RunsHistory } from "@/components/runs/RunsHistory";
import { Filters, type Filter } from "@/components/runs/Filters";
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

function HistoryPage() {
  const { since = 14, day, group, limit = PAGE, unit = "tokens", ...filter } = Route.useSearch();
  const { mill } = useTransports();
  // Memoized on `since` alone: recomputing this from Date.now() on every
  // render would change the ListRuns query key every render (it's part of
  // the request), refetching forever.
  const endedAfter = useMemo(() => fromMs(Date.now() - since * 86_400_000), [since]);

  // "summary" is the view every row here needs (totals, last_step,
  // rounds); "refs" would skip them, and "full" answers the same as
  // "summary" for a ListRuns call (docs/plans/2026-09-28-steading-16.md
  // Risks).
  const strip = useQuery(endedRunsOptions(mill, { statuses: ended, endedAfter, limit: 200, view: "summary" }));
  const page = useQuery(
    endedRunsOptions(mill, {
      statuses: filter.status ? [filter.status] : ended,
      project: filter.project,
      workerRef: filter.worker,
      nodeRef: filter.node,
      endedAfter,
      limit,
      view: "summary",
    }),
  );
  const { runs, pending } = useHistoryRuns(page.data?.runs ?? []);
  const loading = page.isPending || pending;

  return (
    <UnitContext.Provider value={unit}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 pt-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-semibold"><Link to="/runs" search={{}} className="text-muted hover:text-text">Runs</Link> <span className="text-faint">/</span> History</h1>
            <span className="hidden text-xs text-faint sm:inline">ended runs, from <span className="mono">ListRuns</span></span>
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
              <Filters filter={filter} runs={runs} statuses={ended} />
            </div>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          {loading && <p className="py-8 text-center text-sm text-faint">loading…</p>}
          {page.isError && <p className="py-8 text-center text-sm text-bad">could not load runs</p>}
          {!loading && page.isSuccess && runs.length === 0 && <p className="py-8 text-center text-sm text-faint">no runs match</p>}
          {!loading && page.isSuccess && runs.length > 0 && (
            <RunsHistory
              runs={runs}
              stripTotals={dayTotals(strip.data?.runs ?? [])}
              days={since}
              group={group === "node" ? "node" : "day"}
              day={day}
              limit={limit}
              pageSize={PAGE}
              hasMore={(page.data?.runs.length ?? 0) >= limit}
            />
          )}
        </div>
      </div>
    </UnitContext.Provider>
  );
}
