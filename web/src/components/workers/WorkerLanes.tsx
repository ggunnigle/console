import { Cpu } from "lucide-react";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { StepStrip } from "@/components/runs/StepStrip";
import { NodeRef, StatusBadge, Where, Waiting, Meta, explained, idle } from "@/components/runs/shared";
import { fmtDuration } from "@/domain/rounds";
import { cn } from "@/components/ui/cn";

// One lane per worker_ref on a live run, holding what that worker is
// working now. Status carries only the worker_ref on runs, so a worker with
// nothing claimed cannot be shown idle until mill serves a worker fact
// (filed); a run with no worker sits in a lane of its own. Parked and
// waiting runs have released their lease and are not in any lane.
export function WorkerLanes({ runs }: { runs: ConsoleRun[] }) {
  const holding = runs.filter((r) => r.run.status === RunStatus.RUNNING || r.run.status === RunStatus.SELECTING);
  const names = [...new Set(holding.map((r) => r.run.workerRef).filter(Boolean))].sort();
  const lanes = [...names, ""].map((w) => ({ worker: w, runs: holding.filter((r) => r.run.workerRef === w) }));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[repeat(2,minmax(0,1fr))] xl:grid-cols-[repeat(4,minmax(0,1fr))]">
      {lanes.filter((l) => l.worker || l.runs.length).map((l) => (
        <section key={l.worker || "none"} className="min-w-0 rounded-md border border-border bg-surface">
          <h2 className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs">
            <Cpu className="size-3.5 text-faint" />
            <span className="mono font-medium">{l.worker || "no worker"}</span>
            <span className={cn("ml-auto text-[10px] uppercase tracking-wide", l.runs.length ? "text-faint" : "text-ok")}>{l.runs.length ? `${l.runs.length} run${l.runs.length > 1 ? "s" : ""}` : "idle"}</span>
          </h2>
          <div className="flex flex-col gap-2 p-2">
            {l.runs.length === 0 && <p className="px-1 py-3 text-center text-xs text-faint">nothing claimed</p>}
            {l.runs.map((run) => {
              // This lane only ever holds RUNNING/SELECTING runs, so
              // explained()'s FAILED-only summaries/nodeOpen defaults apply.
              const e = explained(run);
              return (
                <article key={run.run.id} className={cn("rounded-md border border-border bg-bg p-2.5", e.need === "stalled" && "border-bad/50", e.need === "person" && "border-wait/40")}>
                  <div className="flex items-center gap-2">
                    <NodeRef run={run} />
                    <StatusBadge run={run} />
                    {run.run.status === RunStatus.RUNNING && <span className="mono ml-auto text-[10px] text-faint" title="since the last step event">{fmtDuration(idle(run))} idle</span>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{run.node.title}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StepStrip run={run} />
                    <Where run={run} e={e} className="text-xs whitespace-nowrap" />
                  </div>
                  <Waiting e={e} className="mt-1 block truncate" />
                  <Meta run={run} worker={false} className="mt-1.5" />
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
