import { Link } from "@tanstack/react-router";
import { CornerLeftUp, RotateCcw } from "lucide-react";
import { FindingSeverity, StepRunStatus } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { rounds, fmtDuration, fmtTokens, fmtUsd, sumTokens, sumUsd } from "@/domain/rounds";
import { toMs } from "@/domain/time";
import { StepCard } from "./StepCard";
import { cn } from "@/components/ui/cn";
import { useUnit } from "@/components/ui/unit";

// The rounds view: the run as a story. One section per round, headed by the
// verdict that caused it; steps in the order they ran; earlier rounds dimmed.
export function RoundTimeline({ run }: { run: ConsoleRun }) {
  const u = useUnit();
  const rs = rounds(run.stepRuns);
  return (
    <div data-testid="view-timeline" className="flex flex-col gap-6">
      {rs.map((r) => {
        const start = toMs(r.steps[0].stepRun?.startedAt);
        const end = r.steps.at(-1)!.stepRun?.endedAt ? toMs(r.steps.at(-1)!.stepRun?.endedAt) : Date.now();
        const cause = r.cause;
        const verdict = cause?.evidence?.value.case === "verdict" ? cause.evidence.value.value : undefined;
        const roundUsd = u.unit === "usd" ? sumUsd(r.steps) : undefined;
        return (
          <section key={r.index} data-testid={`round-${r.index}`} className={cn(!r.live && "opacity-90")}>
            <header className="mb-2 flex items-baseline gap-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <RotateCcw className={cn("size-3.5", r.live ? "text-accent" : "text-faint")} />
                Round {r.index}
                {r.live && <span className="rounded-sm bg-accent-soft px-1.5 text-[10px] font-medium text-accent">live</span>}
              </h2>
              <span className="mono text-[11px] text-faint" title={u.unit === "usd" && roundUsd === undefined ? "no dollar figure on this round" : undefined}>
                {fmtDuration(end - start)} · {u.unit === "usd" ? fmtUsd(roundUsd) : `${fmtTokens(sumTokens(r.steps))} tok`} · {r.steps.length} attempts
              </span>
            </header>

            {cause && (
              <Link
                to="/runs/$id/steps/$stepRunId"
                params={{ id: run.run.id, stepRunId: cause.stepRun?.id ?? "" }}
                search={(prev) => prev}
                className="mb-3 flex gap-2 rounded-md border border-bad/30 bg-bad-soft/40 px-3 py-2 text-xs hover:border-bad"
              >
                <CornerLeftUp className="mt-0.5 size-3.5 shrink-0 text-bad" />
                <div>
                  <div>
                    <span className="font-medium text-bad">caused by {cause.stepRun?.stepName}/{Number(cause.stepRun?.attempt ?? 0)}</span>
                    {verdict && <span className="text-muted"> · {verdict.decision}, {verdict.findings.filter((f) => f.severity === FindingSeverity.BLOCKING).length} blocking</span>}
                    <span className="text-faint"> · reopened implement → review</span>
                  </div>
                  {verdict && (
                    <ul className="mt-1 space-y-0.5 text-muted">
                      {verdict.findings.filter((f) => f.severity === FindingSeverity.BLOCKING).map((f) => (
                        <li key={f.criterion}><span className="mono text-faint">{f.criterion}</span> {f.summary}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </Link>
            )}

            <ol className="relative ml-1 flex flex-col gap-2 border-l border-border pl-3 md:ml-2 md:pl-4">
              {r.steps.map((s) => (
                <li key={s.stepRun?.id} className="relative">
                  <span
                    className={cn(
                      "absolute top-3.5 -left-[17px] size-2.5 rounded-full border-2 border-bg md:-left-[21px]",
                      s.stepRun?.status === StepRunStatus.RUNNING ? "bg-live live-dot" : s.stepRun?.status === StepRunStatus.FAILED ? "bg-bad" : s.stepRun?.status === StepRunStatus.SUPERSEDED ? "bg-superseded" : "bg-ok",
                    )}
                  />
                  <StepCard run={run} s={s} dim={!r.live && s.stepRun?.status === StepRunStatus.SUPERSEDED} />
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

function NotYet({ run }: { run: ConsoleRun }) {
  const seen = new Set(run.stepRuns.map((s) => s.stepRun?.stepName));
  const rest = run.workflow.steps.filter((s) => !seen.has(s.name));
  if (!rest.length) return null;
  return (
    <div className="ml-2 border-l border-dashed border-border pl-4 text-xs text-faint">
      not started: {rest.map((s) => s.name).join(" → ")}
    </div>
  );
}
