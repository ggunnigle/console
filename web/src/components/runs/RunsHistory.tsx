import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import { ExternalLink, GitPullRequest } from "lucide-react";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { byDay, byNode, outcome, durationMs, dayOf, type Day, type Lineage } from "@/domain/history";
import { fmtDuration } from "@/domain/rounds";
import { toMs } from "@/domain/time";
import { useUnit } from "@/components/ui/unit";
import { NOW } from "@/fake/run";
import { StepStrip } from "./StepStrip";
import { NodeRef, StatusBadge } from "./shared";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";

const DAY = 86_400_000;

const weekday = (day: string) => new Date(day + "T12:00:00").toLocaleDateString(undefined, { weekday: "short" });
const dayLabel = (day: string) => {
  const today = dayOf(NOW);
  const yesterday = dayOf(NOW - DAY);
  if (day === today) return "Today";
  if (day === yesterday) return "Yesterday";
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
};
const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
const endedAtMs = (run: ConsoleRun) => (run.run.endedAt ? toMs(run.run.endedAt) : toMs(run.run.createdAt));

// The history: a strip of days to scrub, then the runs of the window,
// newest first, grouped by the day they ended or by the node they
// delivered. `mill status --status done` with a clock and a story.
export function RunsHistory({ runs, days, group, day, limit, pageSize }: { runs: ConsoleRun[]; days: number; group: "day" | "node"; day?: string; limit: number; pageSize: number }) {
  const all = byDay(runs);
  const strip = Array.from({ length: days }, (_, i) => dayOf(NOW - (days - 1 - i) * DAY)).map((d) => all.find((x) => x.day === d) ?? { day: d, runs: [], done: 0, failed: 0, abandoned: 0, tokens: 0, wallMs: 0 });
  const inDay = day ? runs.filter((r) => dayOf(endedAtMs(r)) === day) : runs;
  // One page at a time, newest first, as ListRuns will hand them over.
  const ordered = [...inDay].sort((a, b) => endedAtMs(b) - endedAtMs(a));
  const page = ordered.slice(0, limit);
  const more = ordered.length - page.length;
  return (
    <div>
      <DayStrip days={strip} selected={day} />
      <div className="mt-4">
        {group === "day" ? <ByDay days={byDay(page)} /> : <ByNode lineages={byNode(page)} />}
      </div>
      {more > 0 && (
        <div className="mt-3 flex items-center justify-center gap-3 text-xs text-muted">
          <span>{page.length} of {ordered.length}</span>
          <Link to="/runs/history" search={(prev) => ({ ...prev, limit: limit + pageSize })} className="rounded-md border border-border px-2.5 py-1 hover:text-text">
            show {Math.min(pageSize, more)} more
          </Link>
        </div>
      )}
    </div>
  );
}

// One column per day: done stacked on failed, height by count, tokens
// beneath. Click a day to keep only it; click again to release.
function DayStrip({ days, selected }: { days: Day[]; selected?: string }) {
  const u = useUnit();
  const max = Math.max(1, ...days.map((d) => d.runs.length));
  const total = days.reduce((n, d) => n + d.runs.length, 0);
  const done = days.reduce((n, d) => n + d.done, 0);
  const all = days.flatMap((d) => d.runs.flatMap((r) => r.stepRuns));
  return (
    <div className="rounded-md border border-border bg-surface p-3">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
        <span className="mono text-sm">{total} runs</span>
        <span className="text-muted"><span className="mono text-ok">{done}</span> done · <span className="mono text-bad">{total - done}</span> not</span>
        <span className="text-muted"><span className="mono">{u.of(all)}</span> {u.unit === "usd" ? "spent" : "tokens"}</span>
        <span className="ml-auto text-[11px] text-faint">{u.unit === "usd" ? "dollars as mill reports them; filed against mill" : "input + output tokens"}</span>
      </div>
      <ol className="grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d) => {
          const on = selected === d.day;
          const h = (n: number) => `${(n / max) * 100}%`;
          return (
            <li key={d.day} className="min-w-0">
              <Link
                to="/runs/history"
                search={(prev) => ({ ...prev, day: on ? undefined : d.day, limit: undefined })}
                className={cn("block rounded-sm p-1 hover:bg-surface-2", on && "bg-surface-3 ring-1 ring-accent")}
                title={`${dayLabel(d.day)}: ${d.runs.length} runs, ${d.done} done, ${d.failed} failed, ${d.abandoned} abandoned, ${u.of(d.runs.flatMap((r) => r.stepRuns))}`}
              >
                <div className="flex h-14 flex-col-reverse gap-px">
                  <div className="w-full rounded-[1px] bg-ok/70" style={{ height: h(d.done) }} />
                  <div className="w-full rounded-[1px] bg-bad" style={{ height: h(d.failed) }} />
                  <div className="w-full rounded-[1px] bg-superseded" style={{ height: h(d.abandoned) }} />
                </div>
                <div className="mono mt-1 truncate text-center text-[10px] text-faint"><span className="hidden sm:inline">{weekday(d.day)}</span><span className="sm:hidden">{Number(d.day.slice(-2))}</span></div>
                <div className="mono hidden truncate text-center text-[10px] text-muted sm:block">{d.runs.length ? u.of(d.runs.flatMap((r) => r.stepRuns)) : "·"}</div>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ByDay({ days }: { days: Day[] }) {
  const u = useUnit();
  if (!days.length) return <p className="py-8 text-center text-sm text-faint">nothing ended in this window</p>;
  return (
    <table className="w-full border-collapse text-xs">
      <tbody>
        {days.map((d) => (
          <Fragment key={d.day}>
            <tr>
              <td colSpan={7} className="pt-4 pb-1">
                <div className="flex flex-wrap items-baseline gap-x-3 border-b border-border pb-1">
                  <span className="text-sm font-medium">{dayLabel(d.day)}</span>
                  <span className="mono text-[11px] text-muted">{d.runs.length} runs · <span className="text-ok">{d.done}</span> done{d.failed > 0 && <> · <span className="text-bad">{d.failed}</span> failed</>}{d.abandoned > 0 && <> · {d.abandoned} abandoned</>}</span>
                  <span className="mono ml-auto text-[11px] text-faint">{u.of(d.runs.flatMap((r) => r.stepRuns))} {u.label && `${u.label} `}· {fmtDuration(d.wallMs)} wall</span>
                </div>
              </td>
            </tr>
            {d.runs.map((run) => <HistoryRow key={run.run.id} run={run} />)}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

function HistoryRow({ run }: { run: ConsoleRun }) {
  const o = outcome(run.run, run.stepRuns);
  const u = useUnit();
  return (
    <tr className="border-b border-border/60 align-top hover:bg-surface-2">
      <td className="mono w-12 py-2 pr-3 text-faint">{run.run.endedAt ? clock(toMs(run.run.endedAt)) : "—"}</td>
      <td className="py-2 pr-3">
        <div className="flex max-w-[55vw] items-center gap-2 sm:max-w-[26rem]">
          <NodeRef run={run} className="shrink-0" />
          {run.run.generation > 1n && <span className="mono shrink-0 rounded-sm bg-surface-3 px-1 text-[10px] text-muted" title="generation: a rerun of the node">gen {Number(run.run.generation)}</span>}
          <span className="min-w-0 truncate">{run.node.title}</span>
          <span className="shrink-0 sm:hidden"><StatusBadge run={run} /></span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <StepStrip run={run} />
          <span className="mono text-[10px] text-faint">{run.workflow.name}@{run.workflow.version.slice(0, 7)}</span>
        </div>
      </td>
      <td className="hidden py-2 pr-3 sm:table-cell"><StatusBadge run={run} /></td>
      <td className="hidden py-2 pr-3 md:table-cell"><OutcomeLine run={run} /></td>
      <td className="mono py-2 pr-3 text-right whitespace-nowrap">{fmtDuration(durationMs(run))}</td>
      <td className="mono hidden py-2 text-right sm:table-cell">{u.of(run.stepRuns)}</td>
      <td className="hidden py-2 pl-3 lg:table-cell">
        {o.pr && (
          <a href={o.pr} target="_blank" rel="noreferrer" className="mono flex items-center gap-1 text-[11px] text-muted hover:text-text">
            <GitPullRequest className="size-3" />#{o.pr.split("/").at(-1)}<ExternalLink className="size-3 text-faint" />
          </a>
        )}
      </td>
    </tr>
  );
}

// What the run came to, in one line: the step it died at and how many
// tries it took, or the rounds it needed to land.
export function OutcomeLine({ run, className }: { run: ConsoleRun; className?: string }) {
  const o = outcome(run.run, run.stepRuns);
  const ws = o.step ? run.workflow.steps.find((w) => w.name === o.step) : undefined;
  if (run.run.status === RunStatus.DONE)
    return <span className={cn("text-muted", className)}>{o.rounds === 1 ? "first round" : `${o.rounds} rounds`}{o.commit && <span className="mono text-faint"> · {o.commit}</span>}</span>;
  if (run.run.status === RunStatus.FAILED)
    return (
      <span className={cn("flex items-center gap-1.5 text-bad", className)}>
        {ws && <StepGlyph kind={ws.kind} />}
        <span>died at <span className="font-medium">{o.step}</span></span>
        <span className="mono text-[11px]" title="tries used of allowed">{o.attempts}/{ws ? ws.retries + 1 : "?"}</span>
        {o.rounds > 1 && <span className="text-faint">· {o.rounds} rounds</span>}
      </span>
    );
  return (
    <span className={cn("flex items-center gap-1.5 text-muted", className)}>
      {ws && <StepGlyph kind={ws.kind} />}
      <span>abandoned at {o.step}</span>
    </span>
  );
}

// One row per node: its generations as a chain, and what the node cost
// across all of them, because a rerun's tokens are the node's, not the run's.
function ByNode({ lineages }: { lineages: Lineage[] }) {
  const u = useUnit();
  if (!lineages.length) return <p className="py-8 text-center text-sm text-faint">nothing ended in this window</p>;
  return (
    <table className="w-full border-collapse text-xs">
      <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
        <tr>
          <th className="py-1.5 pr-3 font-medium">node</th>
          <th className="py-1.5 pr-3 font-medium">generations</th>
          <th className="hidden py-1.5 pr-3 font-medium md:table-cell">last ended</th>
          <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell" title="wall time across every generation">time</th>
          <th className="hidden py-1.5 text-right font-medium sm:table-cell" title="across every generation">{u.unit === "usd" ? "cost" : "tokens"}</th>
        </tr>
      </thead>
      <tbody>
        {lineages.map((l) => (
          <tr key={l.nodeRef} className="border-t border-border align-top hover:bg-surface-2">
            <td className="py-2 pr-3">
              <div className="flex max-w-[38vw] items-center gap-2 sm:max-w-[22rem]">
                <NodeRef run={l.latest} className="shrink-0" />
                <span className="min-w-0 truncate">{l.nodeTitle}</span>
              </div>
              <div className="mt-1 text-[11px] text-muted">
                {l.delivered ? <span className="text-ok">delivered</span> : <span className="text-bad">not delivered</span>}
                {l.generations.length > 1 && <span className="text-faint"> · {l.generations.length} generations</span>}
              </div>
            </td>
            <td className="py-2 pr-3">
              <ol className="flex flex-wrap items-center gap-1">
                {l.generations.map((g, i) => {
                  const o = outcome(g.run, g.stepRuns);
                  return (
                    <li key={g.run.id} className="flex items-center gap-1">
                      {i > 0 && <span className="text-faint">→</span>}
                      <Link
                        to="/runs/$id"
                        params={{ id: g.run.id }}
                        className={cn("flex items-center gap-1.5 rounded-full border px-2 py-0.5 hover:bg-surface-3", g.run.status === RunStatus.DONE ? "border-ok/40" : g.run.status === RunStatus.FAILED ? "border-bad/40" : "border-border")}
                        title={`gen ${Number(g.run.generation)}: ${g.run.status}${o.step ? ` at ${o.step}` : ""} · ${fmtDuration(durationMs(g))} · ${u.of(g.stepRuns)}`}
                      >
                        <span className="mono text-[10px] text-faint">g{Number(g.run.generation)}</span>
                        <StatusBadge run={g} />
                        {o.step && <span className="hidden text-muted sm:inline">at {o.step}</span>}
                        {g.run.status === RunStatus.DONE && o.rounds > 1 && <span className="text-faint">{o.rounds} rounds</span>}
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </td>
            <td className="mono hidden py-2 pr-3 text-muted whitespace-nowrap md:table-cell">{l.latest.run.endedAt ? `${dayLabel(dayOf(toMs(l.latest.run.endedAt)))} ${clock(toMs(l.latest.run.endedAt))}` : "—"}</td>
            <td className="mono hidden py-2 pr-3 text-right whitespace-nowrap sm:table-cell">{fmtDuration(l.wallMs)}</td>
            <td className="mono hidden py-2 text-right sm:table-cell">{u.of(l.generations.flatMap((g) => g.stepRuns))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
