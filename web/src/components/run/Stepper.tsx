import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { ConsoleRun } from "@/domain/run";
import { position, rounds, type PositionStatus } from "@/domain/rounds";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { Badge, statusTone } from "@/components/ui/Badge";
import { cn } from "@/components/ui/cn";
import { HoverCard } from "@/components/ui/HoverCard";
import { StepPopover } from "./StepPopover";

const ring: Record<PositionStatus, string> = {
  not_started: "border-border text-faint",
  running: "border-live text-live",
  closed: "border-ok/60 text-ok",
  failed: "border-bad text-bad",
  waiting: "border-wait text-wait",
  superseded: "border-border-strong text-superseded",
};

// docs/domain-model.md §Workflow position. Each step links to its latest
// attempt; the selected one (on a step page) is underlined. On a phone the
// pills would take a third of the screen, so it collapses to the current
// step as a status line and expands on a tap.
export function Stepper({ run }: { run: ConsoleRun }) {
  const params = useParams({ strict: false }) as { stepRunId?: string };
  const pos = position(run.workflow, run.stepRuns);
  const [expanded, setExpanded] = useState(false);
  const cur = pos.find((p) => p.status === "running" || p.status === "waiting" || p.status === "failed") ?? pos.findLast((p) => p.status === "closed");
  const live = rounds(run.stepRuns).at(-1)!;

  const pills = (
    <ol data-testid="stepper" className="flex flex-wrap items-center gap-y-1.5 px-4 py-2.5 md:px-5">
      {pos.map((p, i) => {
        const ws = run.workflow.steps[i];
        const selected = p.latest && p.latest.stepRun?.id === params.stepRunId;
        const inner = (
          <span
            data-testid={`step-pill-${p.step}`}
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
            <HoverCard card={<StepPopover run={run} p={p} />} delay={350}>
              {p.latest ? (
                <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.run.id, stepRunId: p.latest.stepRun?.id ?? "" }} search={(prev) => prev}>
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </HoverCard>
            {i < pos.length - 1 && <span className={cn("mx-1 h-px w-3", p.status === "not_started" ? "bg-border" : "bg-border-strong")} />}
          </li>
        );
      })}
    </ol>
  );

  return (
    <>
      <div className="hidden md:block">{pills}</div>
      <div className="md:hidden">
        <button
          onClick={() => setExpanded((e) => !e)}
          data-testid="stepper-status"
          className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs"
          aria-expanded={expanded}
        >
          {cur && (
            <>
              <StepGlyph kind={run.workflow.steps.find((w) => w.name === cur.step)!.kind} className="text-muted" />
              <span className="font-medium">{cur.step}</span>
              {cur.latest && <span className="mono text-faint">#{Number(cur.latest.stepRun?.attempt ?? 0)}</span>}
              <Badge tone={statusTone(cur.status)} dot={cur.status === "running"}>{cur.status === "not_started" ? "" : cur.status}</Badge>
              <span className="text-faint">step {pos.indexOf(cur) + 1} of {pos.length} · round {live.index}</span>
            </>
          )}
          {expanded ? <ChevronUp className="ml-auto size-4 text-faint" /> : <ChevronDown className="ml-auto size-4 text-faint" />}
        </button>
        {expanded && <div className="border-t border-border">{pills}</div>}
      </div>
    </>
  );
}
