import { Link } from "@tanstack/react-router";
import { CornerLeftUp, RotateCcw } from "lucide-react";
import type { Run } from "@/fake/types";
import { rounds, fmtDuration, fmtTokens, sumTokens } from "@/domain/rounds";
import { StepCard } from "./StepCard";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";

// The rounds view: the run as a story. One section per round, headed by the
// verdict that caused it; steps in the order they ran; earlier rounds dimmed.
export function RoundTimeline({ run }: { run: Run }) {
  const rs = rounds(run);
  return (
    <div data-testid="view-timeline" className="flex flex-col gap-6">
      {rs.map((r) => {
        const start = Date.parse(r.steps[0].started_at);
        const end = r.steps.at(-1)!.ended_at ? Date.parse(r.steps.at(-1)!.ended_at!) : NOW;
        const cause = r.cause;
        const verdict = cause?.evidence?.kind === "verdict" ? cause.evidence : undefined;
        return (
          <section key={r.index} data-testid={`round-${r.index}`} className={cn(!r.live && "opacity-90")}>
            <header className="mb-2 flex items-baseline gap-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <RotateCcw className={cn("size-3.5", r.live ? "text-accent" : "text-faint")} />
                Round {r.index}
                {r.live && <span className="rounded-sm bg-accent-soft px-1.5 text-[10px] font-medium text-accent">live</span>}
              </h2>
              <span className="mono text-[11px] text-faint">{fmtDuration(end - start)} · {fmtTokens(sumTokens(r.steps))} tok · {r.steps.length} attempts</span>
            </header>

            {cause && (
              <Link
                to="/runs/$id/steps/$stepRunId"
                params={{ id: run.id, stepRunId: cause.id }}
                search={(prev) => prev}
                className="mb-3 flex gap-2 rounded-md border border-bad/30 bg-bad-soft/40 px-3 py-2 text-xs hover:border-bad"
              >
                <CornerLeftUp className="mt-0.5 size-3.5 shrink-0 text-bad" />
                <div>
                  <div>
                    <span className="font-medium text-bad">caused by {cause.step_name}/{cause.attempt}</span>
                    {verdict && <span className="text-muted"> · {verdict.decision}, {verdict.findings.filter((f) => f.severity === "blocking").length} blocking</span>}
                    <span className="text-faint"> · reopened implement → review</span>
                  </div>
                  {verdict && (
                    <ul className="mt-1 space-y-0.5 text-muted">
                      {verdict.findings.filter((f) => f.severity === "blocking").map((f) => (
                        <li key={f.criterion}><span className="mono text-faint">{f.criterion}</span> {f.summary}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </Link>
            )}

            <ol className="relative ml-1 flex flex-col gap-2 border-l border-border pl-3 md:ml-2 md:pl-4">
              {r.steps.map((s) => (
                <li key={s.id} className="relative">
                  <span
                    className={cn(
                      "absolute top-3.5 -left-[17px] size-2.5 rounded-full border-2 border-bg md:-left-[21px]",
                      s.status === "running" ? "bg-live live-dot" : s.status === "failed" ? "bg-bad" : s.status === "superseded" ? "bg-superseded" : "bg-ok",
                    )}
                  />
                  <StepCard run={run} s={s} dim={!r.live && s.status === "superseded"} />
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      <NotYet run={run} />
    </div>
  );
}

function NotYet({ run }: { run: Run }) {
  const seen = new Set(run.step_runs.map((s) => s.step_name));
  const rest = run.workflow.steps.filter((s) => !seen.has(s.name));
  if (!rest.length) return null;
  return (
    <div className="ml-2 border-l border-dashed border-border pl-4 text-xs text-faint">
      not started: {rest.map((s) => s.name).join(" → ")}
    </div>
  );
}
