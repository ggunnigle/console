import type { CostBucket, RunSummary, Workflow } from "@/gen/mill/v1/mill_pb";
import { fmtDuration, fmtTokens } from "@/domain/rounds";
import { fmtUsd } from "@/domain/cost";
import { versionStats, type Finding, type StepStats, type VersionStats } from "@/domain/funnel";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";
import { useUnit } from "@/components/ui/unit";

interface FunnelProps {
  workflows: Workflow[];
  findings: Finding[];
  runs: RunSummary[];
  byWorkflow: CostBucket[];
  byStep: CostBucket[];
}

// Where runs die: for each workflow version in the window, every step as a
// stage of a funnel. Lives on the workflows page, because the unit is the
// workflow version, not the run. How many runs reached it, how many it
// killed, how many it made retry, how many rounds its verdicts opened, and
// what it cost — mill's Cost RPC, never re-derived from Inspect per run.
export function Funnel({ workflows, findings, runs, byWorkflow, byStep }: FunnelProps) {
  const versions = versionStats(workflows, runs, byWorkflow, byStep);
  if (!versions.length) return <p className="py-8 text-center text-sm text-faint">nothing ended in this window</p>;
  return (
    <div className="flex flex-col gap-6">
      {findings.length > 0 && <Findings findings={findings} />}
      <Versions versions={versions} />
      {versions.map((v) => (
        <One key={v.workflow.id} version={v} />
      ))}
    </div>
  );
}

function Findings({ findings }: { findings: Finding[] }) {
  return (
    <div className="rounded-md border border-bad/40 bg-bad/5 px-3 py-2 text-xs text-bad">
      {findings.map((f) => (
        <p key={`${f.workflowId}-${f.field}`}>
          {f.workflowId}: could not decode {f.field || "definition"} — {f.detail}
        </p>
      ))}
    </div>
  );
}

function Versions({ versions }: { versions: VersionStats[] }) {
  const u = useUnit();
  return (
    <table className="w-full border-collapse text-xs">
      <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
        <tr>
          <th className="py-1.5 pr-3 font-medium">workflow</th>
          <th className="py-1.5 pr-3 text-right font-medium">runs</th>
          <th className="py-1.5 pr-3 text-right font-medium">delivered</th>
          <th className="py-1.5 pr-3 text-right font-medium">median time</th>
          <th className="py-1.5 pr-3 text-right font-medium">tokens / run</th>
          <th className="hidden py-1.5 font-medium md:table-cell">dies at</th>
        </tr>
      </thead>
      <tbody>
        {versions.map((v) => {
          const rate = v.runs ? v.delivered / v.runs : 0;
          return (
            <tr key={v.workflow.id} className="border-t border-border">
              <td className="mono py-2 pr-3">
                {v.workflow.name}
                <span className="text-faint">@{v.workflow.version.slice(0, 7)}</span>
              </td>
              <td className="mono py-2 pr-3 text-right">{v.runs}</td>
              <td className={cn("mono py-2 pr-3 text-right", rate < 0.5 ? "text-bad" : rate < 0.75 ? "text-live" : "text-ok")}>
                {v.delivered}/{v.runs}
              </td>
              <td className="mono py-2 pr-3 text-right">{fmtDuration(v.medianMs)}</td>
              <td className="mono py-2 pr-3 text-right" title={v.runs && u.unit === "usd" && v.usd === undefined ? "no dollar figure on this total" : undefined}>
                {v.runs ? (u.unit === "usd" ? (v.usd !== undefined ? fmtUsd(v.usd / v.runs) : "—") : fmtTokens(v.tokens / v.runs)) : "·"}
              </td>
              <td className="hidden py-2 md:table-cell">
                {v.diesAt !== "—" ? <span className="mono text-bad">{v.diesAt}</span> : <span className="text-faint">—</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function One({ version }: { version: VersionStats }) {
  const u = useUnit();
  const steps = version.steps;
  const max = Math.max(1, ...steps.map((s) => s.reached));
  const stepAmount = (s: StepStats) => (u.unit === "usd" ? (s.usd ?? 0) : s.tokens);
  const tokMax = Math.max(1, ...steps.map(stepAmount));
  return (
    <section className="rounded-md border border-border bg-surface">
      <h2 className="flex flex-wrap items-baseline gap-x-3 border-b border-border px-3 py-2 text-xs">
        <span className="mono text-sm">
          {version.workflow.name}
          <span className="text-faint">@{version.workflow.version.slice(0, 7)}</span>
        </span>
        <span className="text-muted">
          <span className="mono">{version.runs}</span> runs · <span className="mono text-ok">{version.delivered}</span> delivered
        </span>
        <span className="mono ml-auto text-faint" title={u.unit === "usd" && version.usd === undefined ? "no dollar figure on this total" : undefined}>
          {u.unit === "usd" ? (version.usd !== undefined ? fmtUsd(version.usd) : "—") : `${fmtTokens(version.tokens)} tokens`}
        </span>
      </h2>
      <table className="w-full border-collapse text-xs">
        <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
          <tr>
            <th className="px-3 py-1.5 font-medium">step</th>
            <th className="py-1.5 pr-3 font-medium">reached</th>
            <th className="py-1.5 pr-3 text-right font-medium" title="runs whose last step this was, having failed or been abandoned">died</th>
            <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell" title="runs that needed more than one attempt">retried</th>
            <th className="hidden py-1.5 pr-3 text-right font-medium md:table-cell" title="rounds this step's verdict opened">revises</th>
            <th className="hidden py-1.5 pr-3 font-medium md:table-cell">tokens</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s) => (
            <tr key={s.name} className="border-t border-border/60">
              <td className="px-3 py-1.5">
                <span className="flex items-center gap-1.5">
                  <StepGlyph kind={s.kind} className="text-muted" />
                  {s.name}
                </span>
              </td>
              <td className="w-[30%] py-1.5 pr-3">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 flex-1 rounded-sm bg-surface-3">
                    <div className="flex h-full overflow-hidden rounded-sm" style={{ width: `${(s.reached / max) * 100}%` }}>
                      <div className="h-full bg-ok/60" style={{ width: `${((s.reached - s.died) / Math.max(1, s.reached)) * 100}%` }} />
                      <div className="h-full bg-bad" style={{ width: `${(s.died / Math.max(1, s.reached)) * 100}%` }} />
                    </div>
                  </div>
                  <span className="mono w-6 text-right text-muted">{s.reached}</span>
                </div>
              </td>
              <td className={cn("mono py-1.5 pr-3 text-right", s.died ? "text-bad" : "text-faint")}>{s.died || "·"}</td>
              <td className={cn("mono hidden py-1.5 pr-3 text-right sm:table-cell", s.retried ? "text-live" : "text-faint")}>{s.retried || "·"}</td>
              <td className={cn("mono hidden py-1.5 pr-3 text-right md:table-cell", s.revises ? "text-wait" : "text-faint")}>{s.revises || "·"}</td>
              <td className="hidden w-[18%] py-1.5 pr-3 md:table-cell">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-sm bg-surface-3">
                    <div className="h-full rounded-sm bg-accent/60" style={{ width: `${(stepAmount(s) / tokMax) * 100}%` }} />
                  </div>
                  <span className="mono w-10 text-right text-muted" title={u.unit === "usd" && s.usd === undefined ? "no dollar figure on this total" : undefined}>
                    {u.unit === "usd" ? (s.usd !== undefined ? fmtUsd(s.usd) : "—") : s.tokens ? fmtTokens(s.tokens) : "·"}
                  </span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
