import { Link } from "@tanstack/react-router";
import { Clock, Coins, Cpu, Hand } from "lucide-react";
import { RunStatus, StepRunStatus, type RunSummary } from "@/gen/mill/v1/mill_pb";
import type { Node } from "@/gen/skift/v1/skift_pb";
import type { ConsoleRun } from "@/domain/run";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { fmtDuration, runStatusLabel, statusLabel } from "@/domain/rounds";
import { toMs } from "@/domain/time";
import { useUnit } from "@/components/ui/unit";
import { explain, toRunSummary, type Explanation } from "@/domain/explain";
import type { Filter } from "./Filters";
import { cn } from "@/components/ui/cn";

// The gate Node run.run.gateNodeId resolves to, as services/runs.ts's
// ListNodes call already set on the row — no lookup table needed.
export const gateOf = (run: ConsoleRun): Node | undefined => run.gate;

// A later generation of the same node answers this run's failure.
const superseded = (run: ConsoleRun, summaries: RunSummary[]) =>
  summaries.some((s) => s.run?.nodeRef === run.run.nodeRef && (s.run?.generation ?? 0n) > run.run.generation);

// A composed row paired with its explanation, as every list/card/filter
// this module and its callers pass around.
export type Card = { run: ConsoleRun; e: Explanation };

// docs/domain-model.md §Attention's failed-run rule: a run needing a person
// is answered once a later generation of its node exists, or the node
// itself has closed (nodeOpen is the row's own GetNode result). Lanes that
// never hold a FAILED run (e.g. WorkerLanes) can omit both.
export const explained = (run: ConsoleRun, summaries: RunSummary[] = [], nodeOpen = true): Explanation =>
  explain(toRunSummary(run.run, run.workflow, run.stepRuns), run.workflow, run.stepRuns, gateOf(run), superseded(run, summaries) || !nodeOpen);

// The composing-and-filtering step runs.index.tsx and shared.test.ts both
// need: every reserved filter (docs/domain-model.md §Addresses) applied
// over the already-composed, already-explained rows.
export function filterCards(cards: Card[], filter: Filter): Card[] {
  return cards.filter(
    ({ run, e }) =>
      (!filter.project || run.project.slug === filter.project) &&
      (!filter.status || run.run.status === filter.status) &&
      (!filter.worker || run.run.workerRef === filter.worker) &&
      (!filter.node || run.node.reference === filter.node) &&
      (!filter.need || e.need === filter.need),
  );
}
export const elapsed = (run: ConsoleRun) => (run.run.endedAt ? toMs(run.run.endedAt) : Date.now()) - toMs(run.run.createdAt);
export const idle = (run: ConsoleRun) => {
  const times = run.stepRuns.map((s) => toMs(s.stepRun?.endedAt ?? s.stepRun?.startedAt));
  const last = times.length ? Math.max(...times) : toMs(run.run.createdAt);
  return Date.now() - last;
};

// Structural, not ConsoleRun: /runs/history's HistoryRun carries the same
// run/node fields with no stepRuns array, and these two read nothing else.
export function NodeRef({ run, className }: { run: { run: { id: string }; node: { reference: string } }; className?: string }) {
  return (
    <Link to="/runs/$id" params={{ id: run.run.id }} search={(prev) => prev} className={cn("mono font-medium text-accent hover:underline", className)}>
      {run.node.reference}
    </Link>
  );
}

export function StatusBadge({ run }: { run: { run: { status: RunStatus } } }) {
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
      <span className="flex items-center gap-1" title={u.hint(run.stepRuns) ?? (u.unit === "usd" ? "dollars as mill reports them" : "tokens in+out")}><Coins className="size-3 text-faint" />{u.of(run.stepRuns)}</span>
      {worker && run.run.workerRef && (
        <Link to="/workers/$ref" params={{ ref: run.run.workerRef }} className="flex items-center gap-1 hover:text-text"><Cpu className="size-3 text-faint" />{run.run.workerRef}</Link>
      )}
    </span>
  );
}
