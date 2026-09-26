import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { RunStatus, type RunSummary } from "@/gen/mill/v1/mill_pb";
import { useTransports } from "@/routes/__root";
import { statusOptions } from "@/services/mill/queries";
import { Badge, statusTone } from "@/components/ui/Badge";
import { runStatusLabel, fmtDuration } from "@/domain/rounds";
import { sumTokens, sumUsd } from "@/domain/cost";
import { toMs } from "@/domain/time";
import { cn } from "@/components/ui/cn";
import { UnitContext, UnitSwitch, useUnit, type Unit } from "@/components/ui/unit";

// Reserved filters of the runs address (docs/domain-model.md §Addresses).
// `project`/`node`/`need` need a resolved ConsoleRun (title, gate, workflow)
// this page does not have from Status() alone (see runs.$id.tsx for the run
// that does); they stay accepted in the URL, for a link built elsewhere, but
// have nothing to filter against here.
export interface Filter {
  project?: string;
  status?: RunStatus;
  worker?: string;
  node?: string;
  need?: "person";
}

const statuses: RunStatus[] = [
  RunStatus.SELECTING,
  RunStatus.RUNNING,
  RunStatus.WAITING,
  RunStatus.PARKED,
  RunStatus.DONE,
  RunStatus.FAILED,
  RunStatus.ABANDONED,
];

// The runs index: what Status returns, one row per run, most recently
// updated first (the order StatusResponse already carries). Everything else
// is the URL: the reserved filters (docs/domain-model.md §Addresses) and the
// unit. `need` has no effect here — it depends on a resolved workflow and
// step runs, which Status() does not carry (see runs.$id.tsx, which does).
export const Route = createFileRoute("/runs/")({
  validateSearch: (s: Record<string, unknown>): Filter & { unit?: Unit } => ({
    project: typeof s.project === "string" && s.project ? s.project : undefined,
    status: statuses.find((v) => v === Number(s.status)),
    worker: typeof s.worker === "string" && s.worker ? s.worker : undefined,
    node: typeof s.node === "string" && s.node ? s.node : undefined,
    need: s.need === "person" ? "person" : undefined,
    unit: s.unit === "usd" ? "usd" : undefined,
  }),
  component: RunsIndex,
});

const keep = (f: Filter) => (r: RunSummary) => {
  const run = r.run;
  return !!run &&
    (!f.project || run.nodeRef.split("#")[0] === f.project) &&
    (!f.status || run.status === f.status) &&
    (!f.worker || run.workerRef === f.worker) &&
    (!f.node || run.nodeRef === f.node);
};

function RunsIndex() {
  const { unit = "tokens", ...filter } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { mill } = useTransports();
  const status = useQuery(statusOptions(mill));
  const runs = status.data?.runs ?? [];
  const shown = runs.filter(keep(filter));
  const workers = [...new Set(runs.map((r) => r.run?.workerRef).filter((w): w is string => !!w))].sort();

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
            <select
              aria-label="status"
              value={filter.status ?? ""}
              onChange={(e) => navigate({ search: (prev) => ({ ...prev, status: e.target.value ? Number(e.target.value) : undefined }) })}
              className={cn("rounded-full border bg-transparent px-2 py-0.5 text-xs", filter.status !== undefined ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted")}
            >
              <option value="">any status</option>
              {statuses.map((s) => <option key={s} value={s}>{runStatusLabel[s]}</option>)}
            </select>
            {(workers.length > 1 || filter.worker) && (
              <select
                aria-label="worker"
                value={filter.worker ?? ""}
                onChange={(e) => navigate({ search: (prev) => ({ ...prev, worker: e.target.value || undefined }) })}
                className={cn("mono rounded-full border bg-transparent px-2 py-0.5 text-xs", filter.worker ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted")}
              >
                <option value="">any worker</option>
                {workers.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            )}
            <span className="ml-auto"><UnitSwitch unit={unit} /></span>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          {status.isPending && <p className="py-8 text-center text-sm text-faint">loading…</p>}
          {status.isError && <p className="py-8 text-center text-sm text-bad">could not load runs</p>}
          {status.isSuccess && shown.length === 0 && <p className="py-8 text-center text-sm text-faint">no runs match</p>}
          {status.isSuccess && shown.length > 0 && <RunsList runs={shown} />}
        </div>
      </div>
    </UnitContext.Provider>
  );
}

// A row per RunSummary: everything Status() carries without a per-row
// GetNode/GetProject fan-out. The node reference still links, to the run's
// own page (an id the ledger already gave us) rather than to the node's
// dagger page, which this page has no title or slug for.
function RunsList({ runs }: { runs: RunSummary[] }) {
  const u = useUnit();
  return (
    <table className="w-full border-collapse text-xs">
      <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
        <tr>
          <th className="py-1.5 pr-3 font-medium">reference</th>
          <th className="py-1.5 pr-3 font-medium">status</th>
          <th className="py-1.5 pr-3 text-right font-medium">elapsed</th>
          <th className="py-1.5 pr-3 text-right font-medium">{u.unit === "usd" ? "cost" : "tokens"}</th>
          <th className="py-1.5 font-medium">worker</th>
        </tr>
      </thead>
      <tbody>
        {runs.map((r) => {
          const run = r.run!;
          const elapsed = (run.endedAt ? toMs(run.endedAt) : Date.now()) - toMs(run.createdAt);
          const label = runStatusLabel[run.status];
          const num = u.unit === "usd" ? (sumUsd(r.totals) ?? 0) : sumTokens(r.totals);
          return (
            <tr key={run.id} className="border-t border-border align-top hover:bg-surface-2">
              <td className="py-2 pr-3">
                <Link to="/runs/$id" params={{ id: run.id }} className="mono font-medium text-accent hover:underline">
                  {run.nodeRef}
                </Link>
                {run.generation > 1n && <span className="mono ml-2 text-[10px] text-faint">gen {run.generation}</span>}
              </td>
              <td className="py-2 pr-3"><Badge tone={statusTone(label)} dot={label === "running"}>{label}</Badge></td>
              <td className="mono py-2 pr-3 text-right whitespace-nowrap">{fmtDuration(elapsed)}</td>
              <td className="mono py-2 pr-3 text-right">{u.fmt(num)}</td>
              <td className="mono py-2 whitespace-nowrap">
                {run.workerRef ? (
                  <Link to="/workers/$ref" params={{ ref: run.workerRef }} className="hover:text-text">{run.workerRef}</Link>
                ) : (
                  <span className="text-faint">—</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
