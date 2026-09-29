import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Radio } from "lucide-react";
import { RunStatus, StepRunStatus } from "@/gen/mill/v1/mill_pb";
import { fromMs, toMs } from "@/domain/time";
import { durationMs } from "@/domain/history";
import { useTransports } from "@/routes/__root";
import { statusOptions, endedRunsOptions } from "@/services/mill/queries";
import { useConsoleRuns } from "@/services/runs";
import { useHistoryRuns } from "@/services/runs-history";
import { NodeRef, StatusBadge, Where, Waiting, Meta, explained } from "@/components/runs/shared";
import { OutcomeLine } from "@/components/runs/RunsHistory";
import { StepStrip } from "@/components/runs/StepStrip";
import { fmtDuration } from "@/domain/rounds";
import { UnitContext } from "@/components/ui/unit";

const ENDED = [RunStatus.DONE, RunStatus.FAILED, RunStatus.ABANDONED];

// A worker's page: nothing about the worker itself, only what its own
// worker_ref names on runs — the runs it holds now (live Status) and the
// ones it ended in a window (ListRuns), plus the heartbeats of its live
// runs' open attempts (StepRunDetail.heartbeats, from Inspect). Nothing
// else is claimed about the worker (docs/domain-model.md §Worker).
export const Route = createFileRoute("/workers/$ref")({ component: WorkerPage });

function WorkerPage() {
  const { ref } = Route.useParams();
  const { mill } = useTransports();

  const status = useQuery(statusOptions(mill, {}));
  const liveSummaries = (status.data?.runs ?? []).filter((s) => s.run?.workerRef === ref);
  const { runs: liveRuns, pending: livePending } = useConsoleRuns(liveSummaries);
  const liveLoading = status.isPending || livePending;

  // Same 14-day default as /runs/history, with no window selector: a
  // worker's page is a small enough surface that one fixed window covers
  // it (docs/plans/2026-09-29-steading-19.md Decisions).
  const endedAfter = useMemo(() => fromMs(Date.now() - 14 * 86_400_000), []);
  const ended = useQuery(endedRunsOptions(mill, { workerRef: ref, statuses: ENDED, endedAfter, limit: 50, view: "summary" }));
  const { runs: endedRuns, pending: endedPending } = useHistoryRuns(ended.data?.runs ?? []);
  const endedLoading = ended.isPending || endedPending;

  return (
    <UnitContext.Provider value="tokens">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 py-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="mono text-lg font-semibold">{ref}</h1>
            <Link to="/runs" search={{ worker: ref }} className="ml-auto text-xs text-muted hover:text-text">see on /runs →</Link>
          </div>
        </div>
        <div className="flex flex-col gap-6 px-4 py-4 md:px-5">
          <section>
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-faint">holding now</h2>
            {liveLoading && <p className="py-4 text-center text-sm text-faint">loading…</p>}
            {status.isError && <p className="py-4 text-center text-sm text-bad">could not load live runs</p>}
            {!liveLoading && status.isSuccess && liveRuns.length === 0 && <p className="py-4 text-center text-sm text-faint">nothing claimed</p>}
            {!liveLoading && liveRuns.length > 0 && (
              <div className="flex flex-col gap-2">
                {liveRuns.map((run) => {
                  const e = explained(run);
                  const open = run.stepRuns.filter((s) => s.stepRun?.status === StepRunStatus.RUNNING);
                  return (
                    <article key={run.run.id} className="rounded-md border border-border bg-surface p-2.5">
                      <div className="flex items-center gap-2">
                        <NodeRef run={run} />
                        <StatusBadge run={run} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">{run.node.title}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <StepStrip run={run} />
                        <Where run={run} e={e} className="text-xs whitespace-nowrap" />
                      </div>
                      <Waiting e={e} className="mt-1 block truncate" />
                      <Meta run={run} worker={false} className="mt-1.5" />
                      {open.map((s) => (
                        <div key={s.stepRun?.id} className="mono mt-1.5 flex items-center gap-1 text-[11px] text-muted" title="how many times the harness asked this attempt's session about a background task that had gone silent">
                          <Radio className="size-3 text-faint" />
                          {s.stepRun?.stepName} attempt {Number(s.stepRun?.attempt)}: {Number(s.heartbeats)} heartbeat{Number(s.heartbeats) === 1 ? "" : "s"}
                        </div>
                      ))}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-faint">ended, last 14 days</h2>
            {endedLoading && <p className="py-4 text-center text-sm text-faint">loading…</p>}
            {ended.isError && <p className="py-4 text-center text-sm text-bad">could not load ended runs</p>}
            {!endedLoading && ended.isSuccess && endedRuns.length === 0 && <p className="py-4 text-center text-sm text-faint">nothing ended in this window</p>}
            {!endedLoading && endedRuns.length > 0 && (
              <table className="w-full border-collapse text-xs">
                <tbody>
                  {[...endedRuns].sort((a, b) => toMs(b.run.endedAt) - toMs(a.run.endedAt)).map((run) => (
                    <tr key={run.run.id} className="border-b border-border/60 align-top hover:bg-surface-2">
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-2">
                          <NodeRef run={run} className="shrink-0" />
                          <span className="min-w-0 truncate">{run.node.title}</span>
                        </div>
                      </td>
                      <td className="py-2 pr-3"><StatusBadge run={run} /></td>
                      <td className="hidden py-2 pr-3 md:table-cell"><OutcomeLine run={run} /></td>
                      <td className="mono py-2 text-right whitespace-nowrap">{fmtDuration(durationMs(run))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
    </UnitContext.Provider>
  );
}
