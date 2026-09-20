import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { MoveLeft } from "lucide-react";
import type { Run } from "@/fake/types";
import { rounds } from "@/domain/rounds";
import { StepCard } from "./StepCard";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";

// The grid view: columns are the workflow's steps, rows are rounds. A revise
// is a row between them: an arrow from the failing step back to its target,
// so the span that was thrown away is the empty cells to its right.
export function RoundGrid({ run }: { run: Run }) {
  const rs = rounds(run);
  const steps = run.workflow.steps;
  const col = (name: string) => steps.findIndex((s) => s.name === name);
  // A step that only ever ran once, and once only in round 1, is setup: it
  // gets a narrow column so the loop is what fills the width.
  const attemptsOf = (name: string) => run.step_runs.filter((s) => s.step_name === name).length;
  const firstLoop = steps.findIndex((s) => attemptsOf(s.name) > 1);
  const narrow = (i: number) => firstLoop > 0 && i < firstLoop;
  const cols = `minmax(72px,auto) ${steps.map((_, i) => (narrow(i) ? "minmax(92px, 92px)" : "minmax(150px, 1fr)")).join(" ")}`;
  // Open with the first looping step in view.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-col="${firstLoop}"]`);
    if (el && scroller.current) scroller.current.scrollLeft = Math.max(0, el.offsetLeft - 96);
  }, [firstLoop]);
  // Explicit rows: header, then per round an optional revise row and the round's row.
  let row = 1;
  const placed = rs.map((r) => { const revise = r.cause ? ++row : undefined; const at = ++row; return { r, revise, at }; });

  return (
    <>
    <div ref={scroller} data-testid="view-grid" className="overflow-x-auto">
      <div className="grid gap-x-1.5 gap-y-2" style={{ gridTemplateColumns: cols }}>
        <div className="sticky left-0 z-10 bg-bg" />
        {steps.map((s, i) => (
          <div key={s.name} data-col={i} className="flex min-w-0 items-center gap-1.5 border-b border-border pb-1.5 text-[11px] text-muted">
            <StepGlyph kind={s.kind} className="text-faint" />
            <span className="truncate">{s.name}</span>
            {s.on_failure && <span className="ml-auto truncate text-[10px] text-faint" title={`on_failure: ${s.on_failure}`}>↩ {s.on_failure.split(" ")[1]}</span>}
          </div>
        ))}

        {placed.map(({ r, revise, at }) => {
          const cause = r.cause;
          const target = r.steps[0];
          return (
            <Row key={r.index}>
              {cause && (
                <div
                  data-testid={`revise-${r.index}`}
                  className="flex items-center"
                  style={{ gridRow: revise, gridColumn: `${col(target.step_name) + 2} / ${col(cause.step_name) + 3}` }}
                >
                  <Link
                    to="/runs/$id/steps/$stepRunId"
                    params={{ id: run.id, stepRunId: cause.id }}
                    search={(prev) => prev}
                    className="flex w-full items-center gap-2 rounded-md border border-dashed border-bad/50 bg-bad-soft/30 px-2 py-1 text-[11px] text-bad hover:border-bad"
                  >
                    <MoveLeft className="size-3.5 shrink-0" />
                    <span className="whitespace-nowrap">
                      revise {target.step_name} ← {cause.step_name}/{cause.attempt}
                      {cause.evidence?.kind === "verdict" && `: ${cause.evidence.findings.filter((f) => f.severity === "blocking").length} blocking`}
                    </span>
                    <span className="ml-auto h-px flex-1 border-t border-dashed border-bad/50" />
                  </Link>
                </div>
              )}
              <div style={{ gridRow: at, gridColumn: 1 }} className={cn("sticky left-0 z-10 flex flex-col bg-bg pt-1 text-xs", r.live ? "text-accent" : "text-faint")}>
                <span className="font-semibold">Round {r.index}</span>
                {r.live && <span className="text-[10px]">live</span>}
              </div>
              {steps.map((ws, ci) => {
                const attempts = r.steps.filter((s) => s.step_name === ws.name);
                return (
                  <div key={ws.name} style={{ gridRow: at, gridColumn: ci + 2 }} className={cn("flex min-h-12 flex-col gap-1 rounded-md", !attempts.length && "border border-dashed border-border/60")}>
                    {attempts.map((s) => (
                      <StepCard key={s.id} run={run} s={s} compact={narrow(ci) ? "narrow" : true} dim={s.status === "superseded"} />
                    ))}
                  </div>
                );
              })}
            </Row>
          );
        })}
      </div>
    </div>
    <p className="mt-3 text-[11px] text-faint">Stacked cards in one cell are retries of one step inside one round; a new row is a round, opened only by feedback. Setup steps that ran once are narrowed; scroll left for them.</p>
    </>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
