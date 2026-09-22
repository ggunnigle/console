import { Link } from "@tanstack/react-router";
import type { ConsoleRun } from "@/domain/run";
import { position, type PositionStatus } from "@/domain/rounds";
import { HoverCard } from "@/components/ui/HoverCard";
import { StepPopover } from "@/components/run/StepPopover";
import { cn } from "@/components/ui/cn";

const fill: Record<PositionStatus, string> = {
  not_started: "bg-border",
  running: "bg-live live-dot",
  closed: "bg-ok/70",
  failed: "bg-bad",
  waiting: "bg-wait",
  superseded: "bg-superseded",
};

// The stepper at index size: one cell per workflow step, coloured by the
// status of its latest attempt in the live round (§Workflow position).
// It says how far along a run is without naming a step; hovering a cell
// names it and tells its story, and clicking one opens its latest attempt.
export function StepStrip({ run, className }: { run: ConsoleRun; className?: string }) {
  const pos = position(run.workflow, run.stepRuns);
  return (
    <ol className={cn("flex h-2 items-stretch gap-px", className)} aria-label="workflow position">
      {pos.map((p) => (
        <li key={p.step} className="flex">
          <HoverCard card={<StepPopover run={run} p={p} />} className="flex">
            {p.latest ? (
              <Link
                to="/runs/$id/steps/$stepRunId"
                params={{ id: run.run.id, stepRunId: p.latest.stepRun?.id ?? "" }}
                className={cn("block w-2 rounded-[1px] outline-none hover:ring-1 hover:ring-text/60 focus-visible:ring-1 focus-visible:ring-accent", fill[p.status])}
                aria-label={`${p.step}: ${p.status.replace("_", " ")}`}
              />
            ) : (
              <span tabIndex={0} className={cn("block w-2 rounded-[1px] outline-none hover:ring-1 hover:ring-text/60 focus-visible:ring-1 focus-visible:ring-accent", fill[p.status])} aria-label={`${p.step}: not started`} />
            )}
          </HoverCard>
        </li>
      ))}
    </ol>
  );
}
