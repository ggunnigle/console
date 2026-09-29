import { Link } from "@tanstack/react-router";
import { StepKind, StepRunStatus } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { rounds, durationMs, fmtDuration, fmtTokens, fmtUsd, sumTokens, sumUsd } from "@/domain/rounds";
import { toMs } from "@/domain/time";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";
import { useUnit } from "@/components/ui/unit";

// The waterfall view, docs/domain-model.md §Waterfall. Each attempt as a bar on
// the run's clock, grouped by round; the two sessions as two hues.
export function Waterfall({ run }: { run: ConsoleRun }) {
  const u = useUnit();
  const t0 = toMs(run.run.createdAt);
  const t1 = run.run.endedAt ? toMs(run.run.endedAt) : Date.now();
  const total = t1 - t0;
  const pct = (t: number) => `${((t - t0) / total) * 100}%`;
  const rs = rounds(run.stepRuns);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <div data-testid="view-waterfall" className="rounded-md border border-border bg-surface">
      <div className="grid grid-cols-[200px_1fr_120px] items-center border-b border-border px-3 py-1.5 text-[10px] uppercase tracking-wide text-faint">
        <span>attempt</span>
        <div className="relative h-3">
          {ticks.map((k) => (
            <span key={k} className="mono absolute -translate-x-1/2 whitespace-nowrap normal-case" style={{ left: `${k * 100}%` }}>{fmtDuration(total * k)}</span>
          ))}
        </div>
        <span className="text-right">{u.unit === "usd" ? "cost" : "tokens"}</span>
      </div>
      {rs.map((r) => {
        const roundUsd = u.unit === "usd" ? sumUsd(r.steps) : undefined;
        return (
          <div key={r.index} className="border-b border-border last:border-b-0">
            <div className="flex items-center gap-2 bg-surface-2/60 px-3 py-1 text-[11px]">
              <span className={cn("font-semibold", r.live ? "text-accent" : "text-muted")}>Round {r.index}</span>
              {r.cause && <span className="text-faint">← {r.cause.stepRun?.stepName}/{Number(r.cause.stepRun?.attempt ?? 0)} revise</span>}
              <span className="mono ml-auto text-faint" title={u.unit === "usd" && roundUsd === undefined ? "no dollar figure on this round" : undefined}>
                {u.unit === "usd" ? fmtUsd(roundUsd) : `${fmtTokens(sumTokens(r.steps))} tok`}
              </span>
            </div>
            {r.steps.map((s) => {
              const start = toMs(s.stepRun?.startedAt);
              const d = durationMs(s, Date.now());
              return (
                <Link
                  key={s.stepRun?.id}
                  to="/runs/$id/steps/$stepRunId"
                  params={{ id: run.run.id, stepRunId: s.stepRun?.id ?? "" }}
                  search={(prev) => prev}
                  className="grid grid-cols-[200px_1fr_120px] items-center px-3 py-[3px] text-xs hover:bg-surface-2"
                >
                  <span className={cn("flex items-center gap-1.5 truncate", s.stepRun?.status === StepRunStatus.SUPERSEDED && "text-superseded line-through")}>
                    <StepGlyph kind={s.stepRun?.kind ?? StepKind.UNSPECIFIED} className="text-faint" />
                    {s.stepRun?.stepName}<span className="mono text-faint">#{Number(s.stepRun?.attempt ?? 0)}</span>
                    {s.session?.name && <span className={cn("ml-1 size-1.5 rounded-full", s.session.name === "review" ? "bg-wait" : "bg-accent")} title={`session ${s.session.name}`} />}
                  </span>
                  <div className="relative h-4">
                    {ticks.map((k) => <span key={k} className="absolute top-0 h-full border-l border-border/60" style={{ left: `${k * 100}%` }} />)}
                    <div
                      className={cn(
                        "absolute top-0.5 h-3 min-w-[2px] rounded-sm",
                        s.stepRun?.status === StepRunStatus.RUNNING ? "bg-live live-dot" : s.stepRun?.status === StepRunStatus.FAILED ? "bg-bad" : s.stepRun?.status === StepRunStatus.SUPERSEDED ? "bg-superseded/70" : s.session?.name === "review" ? "bg-wait/80" : s.stepRun?.kind === StepKind.SKILL ? "bg-accent/80" : "bg-done/60",
                      )}
                      style={{ left: pct(start), width: `${(d / total) * 100}%` }}
                      title={`${s.stepRun?.stepName}/${Number(s.stepRun?.attempt ?? 0)} · ${fmtDuration(d)}`}
                    />
                  </div>
                  <span
                    className="mono whitespace-nowrap text-right text-faint"
                    title={u.unit === "usd" && sumUsd([s]) === undefined ? "no dollar figure on this step" : undefined}
                  >
                    {fmtDuration(d)} · {u.unit === "usd" ? fmtUsd(sumUsd([s])) : fmtTokens(sumTokens([s]))}
                  </span>
                </Link>
              );
            })}
          </div>
        );
      })}
      <div className="flex gap-4 px-3 py-1.5 text-[10px] text-faint">
        <span><span className="mr-1 inline-block size-2 rounded-full bg-accent" />implement session</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-wait" />review session</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-done/60" />check / gate / preparatory</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-superseded" />superseded</span>
      </div>
    </div>
  );
}
