import { Link } from "@tanstack/react-router";
import type { Run } from "@/fake/types";
import { rounds, durationMs, fmtDuration, fmtTokens, sumTokens } from "@/domain/rounds";
import { NOW } from "@/fake/run";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";

// The waterfall view, docs/domain-model.md §Waterfall. Each attempt as a bar on
// the run's clock, grouped by round; the two sessions as two hues.
export function Waterfall({ run }: { run: Run }) {
  const t0 = Date.parse(run.created_at);
  const t1 = run.ended_at ? Date.parse(run.ended_at) : NOW;
  const total = t1 - t0;
  const pct = (t: number) => `${((t - t0) / total) * 100}%`;
  const rs = rounds(run);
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
        <span className="text-right">tokens</span>
      </div>
      {rs.map((r) => (
        <div key={r.index} className="border-b border-border last:border-b-0">
          <div className="flex items-center gap-2 bg-surface-2/60 px-3 py-1 text-[11px]">
            <span className={cn("font-semibold", r.live ? "text-accent" : "text-muted")}>Round {r.index}</span>
            {r.cause && <span className="text-faint">← {r.cause.step_name}/{r.cause.attempt} revise</span>}
            <span className="mono ml-auto text-faint">{fmtTokens(sumTokens(r.steps))} tok</span>
          </div>
          {r.steps.map((s) => {
            const start = Date.parse(s.started_at);
            const d = durationMs(s, NOW);
            return (
              <Link
                key={s.id}
                to="/runs/$id/steps/$stepRunId"
                params={{ id: run.id, stepRunId: s.id }}
                search={(prev) => prev}
                className="grid grid-cols-[200px_1fr_120px] items-center px-3 py-[3px] text-xs hover:bg-surface-2"
              >
                <span className={cn("flex items-center gap-1.5 truncate", s.status === "superseded" && "text-superseded line-through")}>
                  <StepGlyph kind={s.kind} className="text-faint" />
                  {s.step_name}<span className="mono text-faint">#{s.attempt}</span>
                  {s.session_name && <span className={cn("ml-1 size-1.5 rounded-full", s.session_name === "review" ? "bg-wait" : "bg-accent")} title={`session ${s.session_name}`} />}
                </span>
                <div className="relative h-4">
                  {ticks.map((k) => <span key={k} className="absolute top-0 h-full border-l border-border/60" style={{ left: `${k * 100}%` }} />)}
                  <div
                    className={cn(
                      "absolute top-0.5 h-3 min-w-[2px] rounded-sm",
                      s.status === "running" ? "bg-live live-dot" : s.status === "failed" ? "bg-bad" : s.status === "superseded" ? "bg-superseded/70" : s.session_name === "review" ? "bg-wait/80" : s.kind === "skill" ? "bg-accent/80" : "bg-done/60",
                    )}
                    style={{ left: pct(start), width: `${(d / total) * 100}%` }}
                    title={`${s.step_name}/${s.attempt} · ${fmtDuration(d)}`}
                  />
                </div>
                <span className="mono whitespace-nowrap text-right text-faint">{fmtDuration(d)} · {fmtTokens(sumTokens([s])) || "0"}</span>
              </Link>
            );
          })}
        </div>
      ))}
      <div className="flex gap-4 px-3 py-1.5 text-[10px] text-faint">
        <span><span className="mr-1 inline-block size-2 rounded-full bg-accent" />implement session</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-wait" />review session</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-done/60" />check / gate / preparatory</span>
        <span><span className="mr-1 inline-block size-2 rounded-full bg-superseded" />superseded</span>
      </div>
    </div>
  );
}
