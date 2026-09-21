import type { Run } from "@/fake/types";
import { needLabel, needOrder, type Explanation } from "@/domain/explain";
import { StepStrip } from "./StepStrip";
import { NodeRef, Where, GateAsk, Meta, explained, elapsed } from "./shared";
import { cn } from "@/components/ui/cn";

// B. The explain feed: one card per run, headlined by the sentence, grouped
// by what it needs. Oldest first within a group, as the inbox sorts.
export function RunsFeed({ runs }: { runs: Run[] }) {
  const cards = runs.map((run) => ({ run, e: explained(run) })).sort((a, b) => elapsed(b.run) - elapsed(a.run));
  const groups = needOrder.map((need) => ({ need, cards: cards.filter((c) => c.e.need === need) })).filter((g) => g.cards.length);
  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => (
        <section key={g.need}>
          <h2 className="mb-2 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-faint">
            <span className={cn("size-1.5 rounded-full", g.need === "person" ? "bg-wait" : g.need === "stalled" ? "bg-bad" : g.need === "moving" ? "bg-live" : "bg-done")} />
            {needLabel[g.need]} <span className="mono">{g.cards.length}</span>
          </h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
            {g.cards.map(({ run, e }) => <Card key={run.id} run={run} e={e} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

// The sentence's lead: the status, then "waiting on" unless the status
// already says so.
function lead(status: Run["status"], parked?: string): string {
  switch (status) {
    case "waiting": return "is waiting on";
    case "parked": return `is parked on ${parked}, waiting on`;
    case "selecting": return "is selecting, waiting on";
    case "failed": return "failed, waiting on";
    case "done": return "is done";
    case "abandoned": return "was abandoned";
    default: return `is ${status}, waiting on`;
  }
}

function Card({ run, e }: { run: Run; e: Explanation }) {
  return (
    <article className={cn("rounded-md border border-border bg-surface p-3", e.need === "person" && "border-wait/40", e.need === "stalled" && "border-bad/40", e.need === "ended" && "opacity-70")}>
      <p className="text-sm leading-snug">
        <NodeRef run={run} /> <span className="text-muted">{e.need === "ended" && run.status === "failed" ? "failed, rerun as a later generation" : lead(run.status, e.parkedReason)}</span> {e.waiting}
      </p>
      <p className="mt-0.5 truncate text-xs text-muted">{run.node_title}</p>
      {e.gate && <GateAsk e={e} className="mt-2" />}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <StepStrip run={run} />
        <Where run={run} e={e} className="text-xs" />
        <Meta run={run} className="ml-auto" />
      </div>
    </article>
  );
}
