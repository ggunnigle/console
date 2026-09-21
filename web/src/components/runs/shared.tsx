import { Link } from "@tanstack/react-router";
import { Clock, Coins, Cpu, Hand } from "lucide-react";
import type { Run } from "@/fake/types";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { fmtDuration } from "@/domain/rounds";
import { useUnit } from "@/components/ui/unit";
import { explain, type Explanation } from "@/domain/explain";
import { gateNodes, runs as everyRun } from "@/fake/fleet";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";

export const gateOf = (id: string) => gateNodes[id];

// A later generation of the same node answers this run's failure.
const superseded = (run: Run) => Object.values(everyRun).some((r) => r.node_ref === run.node_ref && r.generation > run.generation);

export const explained = (run: Run): Explanation => explain(run, gateOf, superseded(run));
export const elapsed = (run: Run) => (run.ended_at ? Date.parse(run.ended_at) : NOW) - Date.parse(run.created_at);
export const idle = (run: Run) => {
  const last = [...run.step_runs].map((s) => s.ended_at ?? s.started_at).sort().at(-1) ?? run.created_at;
  return NOW - Date.parse(last);
};

export function NodeRef({ run, className }: { run: Run; className?: string }) {
  return (
    <Link to="/runs/$id" params={{ id: run.id }} className={cn("mono font-medium text-accent hover:underline", className)}>
      {run.node_ref}
    </Link>
  );
}

export function StatusBadge({ run }: { run: Run }) {
  return <Badge tone={statusTone(run.status)} dot={run.status === "running"}>{run.status}</Badge>;
}

// Where the run is: the current step with its glyph, and tries used of the
// tries the workflow allows (retries + 1). Over the allowance means the
// breaker tripped.
export function Where({ run, e, className }: { run: Run; e: Explanation; className?: string }) {
  if (!e.step) return <span className={cn("text-faint", className)}>{run.status === "selecting" ? "no workflow yet" : "—"}</span>;
  const allowed = e.step.retries + 1;
  return (
    <span className={cn("flex items-center gap-1.5", className)}>
      <StepGlyph kind={e.step.kind} className="text-muted" />
      <span className="font-medium">{e.step.name}</span>
      <span className={cn("mono text-[11px]", e.attempts > 1 ? "text-live" : "text-faint")} title={`tries used of ${allowed} allowed (${e.step.retries} retries)`}>
        {e.attempts}/{allowed}
      </span>
      {e.latest && e.latest.status !== "running" && <Badge tone={statusTone(e.latest.status)}>{e.latest.status}</Badge>}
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

export function Meta({ run, className, worker = true }: { run: Run; className?: string; worker?: boolean }) {
  const u = useUnit();
  return (
    <span className={cn("mono flex flex-wrap items-center gap-x-3 text-[11px] text-muted", className)}>
      <span className="flex items-center gap-1" title="elapsed"><Clock className="size-3 text-faint" />{fmtDuration(elapsed(run))}</span>
      <span className="flex items-center gap-1" title={u.unit === "usd" ? "dollars as mill reports them" : "tokens in+out"}><Coins className="size-3 text-faint" />{u.of(run.step_runs)}</span>
      {worker && run.worker_ref && (
        <Link to="/workers/$ref" params={{ ref: run.worker_ref }} className="flex items-center gap-1 hover:text-text"><Cpu className="size-3 text-faint" />{run.worker_ref}</Link>
      )}
    </span>
  );
}
