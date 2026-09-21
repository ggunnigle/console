import { Fragment } from "react";
import type { ConsoleRun } from "@/domain/run";
import { fmtDuration } from "@/domain/rounds";
import { useUnit } from "@/components/ui/unit";
import { needLabel, needOrder } from "@/domain/explain";
import { StepStrip } from "./StepStrip";
import { NodeRef, StatusBadge, Where, Waiting, Meta, elapsed, explained } from "./shared";
import { cn } from "@/components/ui/cn";

// A. The honest table: `mill status` with the fact behind each status.
// One row per run; the row carries the strip, the step, and the sentence.
export function RunsTable({ runs, grouped }: { runs: ConsoleRun[]; grouped: boolean }) {
  const u = useUnit();
  const rows = runs.map((run) => ({ run, e: explained(run) }));
  const groups = grouped
    ? needOrder.map((need) => ({ need, rows: rows.filter((r) => r.e.need === need) })).filter((g) => g.rows.length)
    : [{ need: undefined, rows }];

  return (
    <table className="w-full border-collapse text-xs">
      <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
        <tr>
          <th className="py-1.5 pr-3 font-medium">node</th>
          <th className="hidden py-1.5 pr-3 font-medium sm:table-cell">status</th>
          <th className="hidden py-1.5 pr-3 font-medium sm:table-cell">step</th>
          <th className="hidden py-1.5 pr-3 font-medium lg:table-cell">waiting on</th>
          <th className="py-1.5 pr-3 text-right font-medium">elapsed</th>
          <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">{u.unit === "usd" ? "cost" : "tokens"}</th>
          <th className="hidden py-1.5 font-medium md:table-cell">worker</th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g) => (
          <Fragment key={g.need ?? "all"}>
            {g.need && (
              <tr>
                <td colSpan={7} className="border-t border-border bg-surface px-1 py-1 text-[10px] font-medium uppercase tracking-wide text-faint">
                  {needLabel[g.need]} <span className="mono">{g.rows.length}</span>
                </td>
              </tr>
            )}
            {g.rows.map(({ run, e }) => (
              <tr key={run.run.id} className={cn("border-t border-border align-top hover:bg-surface-2", e.need === "ended" && "text-muted")}>
                <td className="py-2 pr-3">
                  <div className="flex max-w-[65vw] items-center gap-2 sm:max-w-[28rem]">
                    <NodeRef run={run} className="shrink-0" />
                    <span className="min-w-0 truncate">{run.node.title}</span>
                    <span className="sm:hidden"><StatusBadge run={run} /></span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <StepStrip run={run} />
                    {run.run.generation > 1n && <span className="mono text-[10px] text-faint">gen {run.run.generation}</span>}
                  </div>
                  <Waiting e={e} className="mt-1 block lg:hidden" />
                </td>
                <td className="hidden py-2 pr-3 sm:table-cell"><StatusBadge run={run} /></td>
                <td className="hidden py-2 pr-3 whitespace-nowrap sm:table-cell"><Where run={run} e={e} /></td>
                <td className="hidden py-2 pr-3 lg:table-cell"><Waiting e={e} /></td>
                <td className="mono py-2 pr-3 text-right whitespace-nowrap">{fmtDuration(elapsed(run))}</td>
                <td className="mono hidden py-2 pr-3 text-right sm:table-cell">{u.of(run.stepRuns)}</td>
                <td className="mono hidden py-2 whitespace-nowrap md:table-cell">{run.run.workerRef || <span className="text-faint">—</span>}</td>
                <td className="hidden"><Meta run={run} /></td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
