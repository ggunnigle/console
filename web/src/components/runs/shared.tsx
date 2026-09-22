import { Link } from "@tanstack/react-router";
import { Clock, Coins, Cpu, Hand } from "lucide-react";
import { create } from "@bufbuild/protobuf";
import { RunStatus, StepRunStatus } from "@/gen/mill/v1/mill_pb";
import { NodeSchema, type Node } from "@/gen/dagger/v1/dagger_pb";
import type { ConsoleRun } from "@/domain/run";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { fmtDuration, runStatusLabel, statusLabel } from "@/domain/rounds";
import { toMs } from "@/domain/time";
import { useUnit } from "@/components/ui/unit";
import { explain, toRunSummary, type Explanation } from "@/domain/explain";
import { gateNodes, runs as everyRun } from "@/fake/fleet";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";

// gateNodes is the fake's flattened {reference, title}; dagger's real Node
// carries far more, but nothing here or in explain() reads past those two.
export const gateOf = (id: string): Node | undefined => {
  const g = gateNodes[id];
  return g ? create(NodeSchema, { id, reference: g.reference, title: g.title }) : undefined;
};

// A later generation of the same node answers this run's failure.
const superseded = (run: ConsoleRun) => Object.values(everyRun).some((r) => r.node.reference === run.node.reference && r.run.generation > run.run.generation);

export const explained = (run: ConsoleRun): Explanation => {
  const gate = run.run.gateNodeId ? gateOf(run.run.gateNodeId) : undefined;
  return explain(toRunSummary(run.run, run.workflow, run.stepRuns), run.workflow, run.stepRuns, gate, superseded(run));
};
export const elapsed = (run: ConsoleRun) => (run.run.endedAt ? toMs(run.run.endedAt) : NOW) - toMs(run.run.createdAt);
export const idle = (run: ConsoleRun) => {
  const times = run.stepRuns.map((s) => toMs(s.stepRun?.endedAt ?? s.stepRun?.startedAt));
  const last = times.length ? Math.max(...times) : toMs(run.run.createdAt);
  return NOW - last;
};

export function NodeRef({ run, className }: { run: ConsoleRun; className?: string }) {
  return (
    <Link to="/runs/$id" params={{ id: run.run.id }} className={cn("mono font-medium text-accent hover:underline", className)}>
      {run.node.reference}
    </Link>
  );
}

export function StatusBadge({ run }: { run: ConsoleRun }) {
  const label = runStatusLabel[run.run.status];
  return <Badge tone={statusTone(label)} dot={label === "running"}>{label}</Badge>;
}

// Where the run is: the current step with its glyph, and tries used of the
// tries the workflow allows (retries + 1). Over the allowance means the
// breaker tripped.
export function Where({ run, e, className }: { run: ConsoleRun; e: Explanation; className?: string }) {
  if (!e.step) return <span className={cn("text-faint", className)}>{run.run.status === RunStatus.SELECTING ? "no workflow yet" : "—"}</span>;
  const allowed = e.step.retries + 1;
  const latestStatus = e.latest?.stepRun?.status;
  return (
    <span className={cn("flex items-center gap-1.5", className)}>
      <StepGlyph kind={e.step.kind} className="text-muted" />
      <span className="font-medium">{e.step.name}</span>
      <span className={cn("mono text-[11px]", e.attempts > 1 ? "text-live" : "text-faint")} title={`tries used of ${allowed} allowed (${e.step.retries} retries)`}>
        {e.attempts}/{allowed}
      </span>
      {latestStatus !== undefined && latestStatus !== StepRunStatus.RUNNING && <Badge tone={statusTone(statusLabel[latestStatus])}>{statusLabel[latestStatus]}</Badge>}
    </span>
  );
}

// The sentence `mill explain` prints first: what nothing is moving until.
// An ended run is waiting on nothing, and says nothing.
export function Waiting({ e, className }: { e: Explanation; className?: string }) {
  if (!e.waiting) return null;
  return (
    <span className={cn("text-xs", e.need === "person" ? "text-wait" : e.need === "stalled" ? "text-bad" : "text-muted", className)}>
      <span className="text-faint">waiting on </span>
      {e.waiting}
    </span>
  );
}

export function GateAsk({ e, className }: { e: Explanation; className?: string }) {
  if (!e.gate) return null;
  const [slug, number] = e.gate.reference.split("#");
  return (
    <Link to="/projects/$slug/nodes/$number" params={{ slug, number }} className={cn("flex min-w-0 items-center gap-1.5 text-xs text-wait hover:underline", className)}>
      <Hand className="size-3 shrink-0" />
      <span className="mono shrink-0">{e.gate.reference}</span>
      <span className="min-w-0 truncate">{e.gate.title}</span>
    </Link>
  );
}

export function Meta({ run, className, worker = true }: { run: ConsoleRun; className?: string; worker?: boolean }) {
  const u = useUnit();
  return (
    <span className={cn("mono flex flex-wrap items-center gap-x-3 text-[11px] text-muted", className)}>
      <span className="flex items-center gap-1" title="elapsed"><Clock className="size-3 text-faint" />{fmtDuration(elapsed(run))}</span>
      <span className="flex items-center gap-1" title={u.unit === "usd" ? "dollars as mill reports them" : "tokens in+out"}><Coins className="size-3 text-faint" />{u.of(run.stepRuns)}</span>
      {worker && run.run.workerRef && (
        <Link to="/workers/$ref" params={{ ref: run.run.workerRef }} className="flex items-center gap-1 hover:text-text"><Cpu className="size-3 text-faint" />{run.run.workerRef}</Link>
      )}
    </span>
  );
}
