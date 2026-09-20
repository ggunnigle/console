import { Link, useNavigate } from "@tanstack/react-router";
import { Copy, ExternalLink, GitCommit, CornerLeftUp, CornerRightDown } from "lucide-react";
import type { Run, StepRun } from "@/fake/types";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";
import { durationMs, fmtDuration, fmtTokens, tokens, rounds } from "@/domain/rounds";
import { fold } from "@/domain/folds";
import { useActivity } from "@/fake/useActivity";
import { NOW } from "@/fake/run";
import { Transcript } from "./Transcript";
import { EvidenceChip } from "@/components/run/StepCard";

export type Tab = "transcript" | "evidence" | "cost";

export function StepDetail({ run, s, tab }: { run: Run; s: StepRun; tab: Tab }) {
  const ws = run.workflow.steps.find((w) => w.name === s.step_name)!;
  const attempts = run.step_runs.filter((x) => x.step_name === s.step_name);
  const rs = rounds(run);
  const round = rs.find((r) => r.steps.some((x) => x.id === s.id))!;
  const causedBy = s.feedback_from ? run.step_runs.find((x) => x.id === s.feedback_from) : undefined;
  const caused = run.step_runs.find((x) => x.feedback_from === s.id);
  const { records, live } = useActivity(s.id);
  const navigate = useNavigate();

  return (
    <div data-testid="step-detail" className="flex flex-col md:min-h-0 md:flex-1">
      <div className="border-b border-border bg-surface px-4 py-3 md:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <StepGlyph kind={s.kind} className="text-muted" />
          <h2 className="text-base font-semibold">{s.step_name}</h2>
          <Badge tone={statusTone(s.status)} dot={s.status === "running"}>{s.status}</Badge>
          <span className="text-xs text-faint">round {round.index}{round.live && " (live)"}</span>

          {/* Attempt switcher: attempts of this step across every round. */}
          <div data-testid="attempts" className="ml-auto flex items-center gap-1 rounded-md border border-border p-0.5">
            <span className="px-1.5 text-[10px] uppercase tracking-wide text-faint">attempt</span>
            {attempts.map((a) => (
              <Link
                key={a.id}
                to="/runs/$id/steps/$stepRunId"
                params={{ id: run.id, stepRunId: a.id }}
                search={(prev) => prev}
                className={cn(
                  "mono rounded-sm px-2 py-0.5 text-xs",
                  a.id === s.id ? "bg-surface-3 text-text" : "text-muted hover:text-text",
                  a.status === "failed" && "text-bad",
                  a.status === "superseded" && "line-through",
                )}
                title={`${a.status} · round ${rs.find((r) => r.steps.includes(a))?.index}`}
              >
                #{a.attempt}
              </Link>
            ))}
          </div>
        </div>

        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs sm:grid-cols-[auto_1fr_auto_1fr_auto_1fr]">
          {ws.skill && <><dt className="text-faint">skill</dt><dd className="mono">{ws.skill}</dd></>}
          {s.session_name && (
            <>
              <dt className="text-faint">session</dt>
              <dd className="flex items-center gap-1.5">
                <span className="mono">{s.session_name}</span>
                <span className="mono text-faint">{s.session_id}</span>
                <button className="text-faint hover:text-text" title="copy session id"><Copy className="size-3" /></button>
              </dd>
            </>
          )}
          {ws.harness && <><dt className="text-faint">harness</dt><dd className="mono">claude · {ws.harness.model} · {ws.harness.effort}</dd></>}
          <dt className="text-faint">evidence</dt><dd className="flex items-center gap-2">{ws.evidence} <EvidenceChip s={s} run={run} /></dd>
          {s.base_commit && (
            <>
              <dt className="text-faint">base</dt>
              <dd><a className="mono flex items-center gap-1 hover:text-accent" href={`${run.vcs_url}/commit/${s.base_commit}`} target="_blank" rel="noreferrer"><GitCommit className="size-3" />{s.base_commit}<ExternalLink className="size-2.5 text-faint" /></a></dd>
            </>
          )}
          <dt className="text-faint">duration</dt><dd className="mono">{fmtDuration(durationMs(s, NOW))}</dd>
          <dt className="text-faint">retries</dt><dd className="mono">{round.steps.filter((x) => x.step_name === s.step_name && x.started_at <= s.started_at).length - 1} of {ws.retries} used{ws.on_failure && <span className="text-faint"> · then {ws.on_failure}</span>}</dd>
          {s.heartbeats > 0 && <><dt className="text-faint">heartbeats</dt><dd className="mono text-live">{s.heartbeats}</dd></>}
        </dl>

        {(causedBy || caused) && (
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {causedBy && (
              <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.id, stepRunId: causedBy.id }} search={(prev) => prev} className="flex items-center gap-1 rounded-md border border-bad/30 px-2 py-1 text-bad hover:border-bad">
                <CornerLeftUp className="size-3" /> answers {causedBy.step_name}/{causedBy.attempt}'s revise
              </Link>
            )}
            {caused && (
              <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.id, stepRunId: caused.id }} search={(prev) => prev} className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-muted hover:border-accent hover:text-text">
                <CornerRightDown className="size-3" /> sent the run back to {caused.step_name}/{caused.attempt}
              </Link>
            )}
          </div>
        )}

        <div role="tablist" className="mt-3 -mb-3 flex gap-1 text-xs">
          {(["transcript", "evidence", "cost"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => navigate({ to: ".", search: (prev: Record<string, unknown>) => ({ ...prev, tab: t }) } as never)}
              className={cn("border-b-2 px-3 py-1.5", tab === t ? "border-accent text-text" : "border-transparent text-muted hover:text-text")}
            >
              {t === "transcript" && s.kind !== "skill" ? "output" : t}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-4 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-5">
        {tab === "transcript" && <Transcript folds={fold(records)} live={live} />}
        {tab === "evidence" && <EvidencePanel s={s} run={run} />}
        {tab === "cost" && <CostPanel s={s} />}
      </div>
    </div>
  );
}

function EvidencePanel({ s, run }: { s: StepRun; run: Run }) {
  const e = s.evidence;
  if (!e) return <div className="text-xs text-faint">No evidence: the attempt {s.status === "running" ? "is still running" : `ended ${s.status}`} and closed nothing.</div>;
  return (
    <div className="flex max-w-2xl flex-col gap-3 text-xs">
      <div className="rounded-md border border-border bg-surface p-3">
        <div className="mb-1 text-[10px] uppercase tracking-wide text-faint">kind</div>
        <div className="flex items-center gap-2 text-sm"><span className="mono">{e.kind}</span><EvidenceChip s={s} run={run} /></div>
        <div className="mt-2 text-[11px] text-faint">verified by <span className="mono text-muted">mill/{e.kind === "verdict" ? "verdict-schema" : e.kind === "exit" ? "check" : e.kind}</span> at <span className="mono text-muted">{s.ended_at && new Date(s.ended_at).toLocaleTimeString([], { hour12: false })}</span></div>
      </div>
      {e.kind === "verdict" && (
        <div className="rounded-md border border-border bg-surface p-3">
          <div className="mb-2 text-[10px] uppercase tracking-wide text-faint">findings</div>
          <ul className="space-y-1.5">
            {e.findings.map((f) => (
              <li key={f.criterion} className="flex gap-2">
                <Badge tone={f.severity === "blocking" ? "bad" : "muted"}>{f.severity}</Badge>
                <span className="mono text-faint">{f.criterion}</span>
                <span>{f.summary}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 text-[11px] text-faint">also on the node as artifact <span className="mono">{s.step_name}-{run.generation}.{s.attempt}.md</span></div>
        </div>
      )}
      {e.kind === "exit" && e.output !== undefined && (
        <pre className="mono rounded-md border border-border bg-bg p-3 text-muted">{e.output || "(no output)"}</pre>
      )}
      <pre className="mono rounded-md border border-border bg-bg p-3 text-faint">{JSON.stringify(e, null, 2)}</pre>
    </div>
  );
}

function CostPanel({ s }: { s: StepRun }) {
  const t = tokens([s]);
  const rows = Object.entries(t);
  if (!rows.length) return <div className="text-xs text-faint">No model usage: a {s.kind} step spends no tokens.</div>;
  return (
    <table className="text-xs">
      <thead className="text-[10px] uppercase tracking-wide text-faint">
        <tr><th className="pr-6 text-left font-medium">model</th><th className="pr-6 text-right font-medium">input</th><th className="pr-6 text-right font-medium">output</th><th className="pr-6 text-right font-medium">cache read</th><th className="text-right font-medium">dollars</th></tr>
      </thead>
      <tbody className="mono">
        {rows.map(([m, v]) => (
          <tr key={m}><td className="pr-6">{m}</td><td className="pr-6 text-right">{fmtTokens(v.in)}</td><td className="pr-6 text-right">{fmtTokens(v.out)}</td><td className="pr-6 text-right">{fmtTokens(v.cache)}</td><td className="text-right text-faint" title="filed against mill: the service holds the rate">—</td></tr>
        ))}
      </tbody>
    </table>
  );
}
