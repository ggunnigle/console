import { RunStatus, StepKind, StepRunStatus, type Step } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { durationMs, outcome, stepRunsOf } from "@/domain/history";
import { fmtDuration, sumTokens, sumUsd } from "@/domain/rounds";
import { useUnit } from "@/components/ui/unit";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";

interface StepStat {
  name: string;
  kind: StepKind;
  reached: number; // runs that started the step
  passed: number; // runs that closed it at least once
  diedHere: number; // runs whose last step run was this step, and that failed or were abandoned
  retried: number; // runs that needed more than one attempt
  attempts: number; // total attempts
  revises: number; // rounds opened by this step's verdict
  tokens: number;
  usd: number;
  cost: (unit: "usd" | "tokens") => number;
}

interface FunnelStat {
  workflow: string;
  version: string;
  runs: number;
  done: number;
  steps: StepStat[];
  tokens: number;
  usd: number;
  cost: (unit: "usd" | "tokens") => number;
  medianMs: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

// Where runs die, per workflow version: each step as a funnel stage.
// Computed here from step runs; mill's `Cost` RPC is filed and not yet on
// the wire — this becomes a fetch once it lands (runs.history.tsx:55).
function funnels(runs: ConsoleRun[]): FunnelStat[] {
  const m = new Map<string, ConsoleRun[]>();
  for (const r of runs) {
    const k = `${r.workflow.name}@${r.workflow.version}`;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.values()]
    .map((rs) => {
      const wf = rs[0].workflow;
      const steps = wf.steps.map((ws: Step): StepStat => {
        const st: StepStat = { name: ws.name, kind: ws.kind, reached: 0, passed: 0, diedHere: 0, retried: 0, attempts: 0, revises: 0, tokens: 0, usd: 0, cost: (unit) => (unit === "usd" ? st.usd : st.tokens) };
        for (const r of rs) {
          const mine = stepRunsOf(r, ws.name);
          if (!mine.length) continue;
          st.reached += 1;
          st.attempts += mine.length;
          if (mine.length > 1) st.retried += 1;
          if (mine.some((s) => s.stepRun?.status === StepRunStatus.CLOSED)) st.passed += 1;
          st.tokens += sumTokens(mine);
          st.usd += sumUsd(mine) ?? 0;
          st.revises += r.stepRuns.filter((s) => s.stepRun?.feedbackFrom && mine.some((v) => v.stepRun?.id === s.stepRun?.feedbackFrom)).length;
          const o = outcome(r.run, r.stepRuns);
          if (o.step === ws.name && (r.run.status === RunStatus.FAILED || r.run.status === RunStatus.ABANDONED)) st.diedHere += 1;
        }
        return st;
      });
      const f: FunnelStat = {
        workflow: wf.name,
        version: wf.version,
        runs: rs.length,
        done: rs.filter((r) => r.run.status === RunStatus.DONE).length,
        steps,
        tokens: rs.reduce((n, r) => n + sumTokens(r.stepRuns), 0),
        usd: rs.reduce((n, r) => n + (sumUsd(r.stepRuns) ?? 0), 0),
        cost: (unit) => (unit === "usd" ? f.usd : f.tokens),
        medianMs: median(rs.map(durationMs)),
      };
      return f;
    })
    .sort((a, b) => b.runs - a.runs);
}

// Where runs die: for each workflow version in the window, every step as a
// stage of a funnel. Lives on the workflows page, because the unit is the
// workflow version, not the run. How many runs reached it, how many it killed, how
// many it made retry, how many rounds its verdicts opened, and what it
// cost. `mill cost` by step, with the outcomes beside the tokens.
export function Funnel({ runs }: { runs: ConsoleRun[] }) {
  const fs = funnels(runs);
  if (!fs.length) return <p className="py-8 text-center text-sm text-faint">nothing ended in this window</p>;
  return (
    <div className="flex flex-col gap-6">
      <Versions fs={fs} />
      {fs.map((f) => <One key={`${f.workflow}@${f.version}`} f={f} />)}
    </div>
  );
}

function Versions({ fs }: { fs: FunnelStat[] }) {
  const u = useUnit();
  return (
    <table className="w-full border-collapse text-xs">
      <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
        <tr>
          <th className="py-1.5 pr-3 font-medium">workflow</th>
          <th className="py-1.5 pr-3 text-right font-medium">runs</th>
          <th className="py-1.5 pr-3 text-right font-medium">delivered</th>
          <th className="py-1.5 pr-3 text-right font-medium">median time</th>
          <th className="py-1.5 pr-3 text-right font-medium">{u.unit === "usd" ? "cost" : "tokens"} / run</th>
          <th className="hidden py-1.5 font-medium md:table-cell">dies at</th>
        </tr>
      </thead>
      <tbody>
        {fs.map((f) => {
          const rate = f.done / f.runs;
          const worst = [...f.steps].sort((a, b) => b.diedHere - a.diedHere)[0];
          return (
            <tr key={`${f.workflow}@${f.version}`} className="border-t border-border">
              <td className="mono py-2 pr-3">{f.workflow}<span className="text-faint">@{f.version.slice(0, 7)}</span></td>
              <td className="mono py-2 pr-3 text-right">{f.runs}</td>
              <td className={cn("mono py-2 pr-3 text-right", rate < 0.5 ? "text-bad" : rate < 0.75 ? "text-live" : "text-ok")}>{f.done}/{f.runs}</td>
              <td className="mono py-2 pr-3 text-right">{fmtDuration(f.medianMs)}</td>
              <td className="mono py-2 pr-3 text-right">{u.fmt(f.cost(u.unit) / f.runs)}</td>
              <td className="hidden py-2 md:table-cell">{worst && worst.diedHere > 0 ? <span className="flex items-center gap-1.5"><StepGlyph kind={worst.kind} className="text-muted" />{worst.name} <span className="mono text-bad">{worst.diedHere}</span></span> : <span className="text-faint">—</span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function One({ f }: { f: FunnelStat }) {
  const u = useUnit();
  const max = Math.max(1, ...f.steps.map((s) => s.reached));
  const tokMax = Math.max(1, ...f.steps.map((s) => s.cost(u.unit)));
  return (
    <section className="rounded-md border border-border bg-surface">
      <h2 className="flex flex-wrap items-baseline gap-x-3 border-b border-border px-3 py-2 text-xs">
        <span className="mono text-sm">{f.workflow}<span className="text-faint">@{f.version.slice(0, 7)}</span></span>
        <span className="text-muted"><span className="mono">{f.runs}</span> runs · <span className="mono text-ok">{f.done}</span> delivered</span>
        <span className="mono ml-auto text-faint">{u.fmt(f.cost(u.unit))} {u.label}</span>
      </h2>
      <table className="w-full border-collapse text-xs">
        <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
          <tr>
            <th className="px-3 py-1.5 font-medium">step</th>
            <th className="py-1.5 pr-3 font-medium">reached</th>
            <th className="py-1.5 pr-3 text-right font-medium" title="runs whose last step this was, having failed or been abandoned">died</th>
            <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell" title="runs that needed more than one attempt">retried</th>
            <th className="hidden py-1.5 pr-3 text-right font-medium md:table-cell" title="rounds this step's verdict opened">revises</th>
            <th className="hidden py-1.5 pr-3 font-medium md:table-cell">{u.unit === "usd" ? "cost" : "tokens"}</th>
          </tr>
        </thead>
        <tbody>
          {f.steps.map((s) => (
            <tr key={s.name} className="border-t border-border/60">
              <td className="px-3 py-1.5">
                <span className="flex items-center gap-1.5"><StepGlyph kind={s.kind} className="text-muted" />{s.name}</span>
              </td>
              <td className="w-[30%] py-1.5 pr-3">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 flex-1 rounded-sm bg-surface-3">
                    <div className="flex h-full overflow-hidden rounded-sm" style={{ width: `${(s.reached / max) * 100}%` }}>
                      <div className="h-full bg-ok/60" style={{ width: `${((s.reached - s.diedHere) / Math.max(1, s.reached)) * 100}%` }} />
                      <div className="h-full bg-bad" style={{ width: `${(s.diedHere / Math.max(1, s.reached)) * 100}%` }} />
                    </div>
                  </div>
                  <span className="mono w-6 text-right text-muted">{s.reached}</span>
                </div>
              </td>
              <td className={cn("mono py-1.5 pr-3 text-right", s.diedHere ? "text-bad" : "text-faint")}>{s.diedHere || "·"}</td>
              <td className={cn("mono hidden py-1.5 pr-3 text-right sm:table-cell", s.retried ? "text-live" : "text-faint")}>{s.retried || "·"}</td>
              <td className={cn("mono hidden py-1.5 pr-3 text-right md:table-cell", s.revises ? "text-wait" : "text-faint")}>{s.revises || "·"}</td>
              <td className="hidden w-[18%] py-1.5 pr-3 md:table-cell">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-sm bg-surface-3"><div className="h-full rounded-sm bg-accent/60" style={{ width: `${(s.cost(u.unit) / tokMax) * 100}%` }} /></div>
                  <span className="mono w-10 text-right text-muted">{s.cost(u.unit) ? u.fmt(s.cost(u.unit)) : "·"}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
