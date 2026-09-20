import { Link, useParams } from "@tanstack/react-router";
import type { Run } from "@/fake/types";
import { position, type PositionStatus } from "@/domain/rounds";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";

const ring: Record<PositionStatus, string> = {
  not_started: "border-border text-faint",
  running: "border-live text-live",
  closed: "border-ok/60 text-ok",
  failed: "border-bad text-bad",
  waiting: "border-wait text-wait",
  superseded: "border-border-strong text-superseded",
};

// docs/domain-model.md §Workflow position. Each step links to its latest
// attempt; the selected one (on a step page) is underlined.
export function Stepper({ run }: { run: Run }) {
  const params = useParams({ strict: false }) as { stepRunId?: string };
  const pos = position(run);
  return (
    <ol data-testid="stepper" className="flex flex-wrap items-center gap-y-1.5 px-5 py-2.5">
      {pos.map((p, i) => {
        const ws = run.workflow.steps[i];
        const selected = p.latest && p.latest.id === params.stepRunId;
        const inner = (
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap transition-colors",
              ring[p.status],
              p.latest && "hover:bg-surface-2",
              selected && "bg-surface-3 ring-1 ring-accent",
            )}
          >
            <StepGlyph kind={ws.kind} />
            <span className={cn(p.status === "superseded" && "line-through decoration-superseded/60")}>{p.step}</span>
            {p.attempts > 1 && <span className="mono rounded-sm bg-surface-3 px-1 text-[10px] text-muted">×{p.attempts}</span>}
            {p.status === "running" && <span className="live-dot size-1.5 rounded-full bg-live" />}
          </span>
        );
        return (
          <li key={p.step} className="flex items-center">
            {p.latest ? (
              <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.id, stepRunId: p.latest.id }} search={(prev) => prev}>
                {inner}
              </Link>
            ) : (
              inner
            )}
            {i < pos.length - 1 && <span className={cn("mx-1 h-px w-3", p.status === "not_started" ? "bg-border" : "bg-border-strong")} />}
          </li>
        );
      })}
    </ol>
  );
}
