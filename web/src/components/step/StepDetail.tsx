import { useMemo } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Copy, ExternalLink, GitCommit, CornerLeftUp, CornerRightDown } from "lucide-react";
import { FindingSeverity, OnFailureKind, StepKind, StepRunStatus, type StepRunDetail } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";
import { durationMs, fmtDuration, fmtTokens, fmtUsd, tokens, rounds, statusLabel } from "@/domain/rounds";
import { evidenceLabel } from "@/domain/explain";
import { stepRunsOf } from "@/domain/history";
import { harnessChoice, stepOf } from "@/domain/step";
import { toDate, toMs } from "@/domain/time";
import { fold } from "@/domain/folds";
import { useStepActivity } from "@/services/mill/logs";
import { createMillClient } from "@/services/mill/client";
import { useTransports } from "@/routes/__root";
import { Transcript } from "./Transcript";
import { EvidenceChip } from "@/components/run/StepCard";

export type Tab = "transcript" | "evidence" | "cost";

export function StepDetail({ run, s, tab }: { run: ConsoleRun; s: StepRunDetail; tab: Tab }) {
  const ws = stepOf(run.workflow, s.stepRun?.stepName ?? "");
  const { model, effort } = harnessChoice(ws);
  const attempts = stepRunsOf(run, s.stepRun?.stepName ?? "");
  const rs = rounds(run.stepRuns);
  const round = rs.find((r) => r.steps.some((x) => x.stepRun?.id === s.stepRun?.id))!;
  const causedBy = s.stepRun?.feedbackFrom ? run.stepRuns.find((x) => x.stepRun?.id === s.stepRun?.feedbackFrom) : undefined;
  const caused = run.stepRuns.find((x) => x.stepRun?.feedbackFrom === s.stepRun?.id);
  const { mill } = useTransports();
  const millClient = useMemo(() => createMillClient(mill), [mill]);
  const activity = useStepActivity(millClient, { id: run.run.id, step: s.stepRun?.stepName ?? "", attempt: s.stepRun?.attempt ?? 0n });
  const navigate = useNavigate();
  const status = s.stepRun?.status ?? StepRunStatus.UNSPECIFIED;
  const label = statusLabel[status];

  return (
    <div data-testid="step-detail" className="flex flex-col md:min-h-0 md:flex-1">
      <div className="border-b border-border bg-surface px-4 py-3 md:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <StepGlyph kind={ws.kind} className="text-muted" />
          <h2 className="text-base font-semibold">{s.stepRun?.stepName}</h2>
          <Badge tone={statusTone(label)} dot={status === StepRunStatus.RUNNING}>{label}</Badge>
          <span className="text-xs text-faint">round {round.index}{round.live && " (live)"}</span>

          {/* Attempt switcher: attempts of this step across every round. */}
          <div data-testid="attempts" className="ml-auto flex items-center gap-1 rounded-md border border-border p-0.5">
            <span className="px-1.5 text-[10px] uppercase tracking-wide text-faint">attempt</span>
            {attempts.map((a) => (
              <Link
                key={a.stepRun?.id}
                to="/runs/$id/steps/$stepRunId"
                params={{ id: run.run.id, stepRunId: a.stepRun?.id ?? "" }}
                search={(prev) => prev}
                className={cn(
                  "mono rounded-sm px-2 py-0.5 text-xs",
                  a.stepRun?.id === s.stepRun?.id ? "bg-surface-3 text-text" : "text-muted hover:text-text",
                  a.stepRun?.status === StepRunStatus.FAILED && "text-bad",
                  a.stepRun?.status === StepRunStatus.SUPERSEDED && "line-through",
                )}
                title={`${statusLabel[a.stepRun?.status ?? StepRunStatus.UNSPECIFIED]} · round ${rs.find((r) => r.steps.includes(a))?.index}`}
              >
                #{Number(a.stepRun?.attempt ?? 0)}
              </Link>
            ))}
          </div>
        </div>

        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs sm:grid-cols-[auto_1fr_auto_1fr_auto_1fr]">
          {ws.skill && <><dt className="text-faint">skill</dt><dd className="mono">{ws.skill.name}</dd></>}
          {s.session?.name && (
            <>
              <dt className="text-faint">session</dt>
              <dd className="flex items-center gap-1.5">
                <span className="mono">{s.session.name}</span>
                <span className="mono text-faint">{s.session.id}</span>
                <button className="text-faint hover:text-text" title="copy session id"><Copy className="size-3" /></button>
              </dd>
            </>
          )}
          {model && <><dt className="text-faint">harness</dt><dd className="mono">claude · {model} · {effort}</dd></>}
          <dt className="text-faint">evidence</dt><dd className="flex items-center gap-2">{evidenceLabel[ws.evidence]} <EvidenceChip s={s} run={run} /></dd>
          {s.stepRun?.baseCommit && (
            <>
              <dt className="text-faint">base</dt>
              <dd><a className="mono flex items-center gap-1 hover:text-accent" href={`${run.project.vcsUrl}/commit/${s.stepRun.baseCommit}`} target="_blank" rel="noreferrer"><GitCommit className="size-3" />{s.stepRun.baseCommit}<ExternalLink className="size-2.5 text-faint" /></a></dd>
            </>
          )}
          <dt className="text-faint">duration</dt><dd className="mono">{fmtDuration(durationMs(s, Date.now()))}</dd>
          <dt className="text-faint">retries</dt><dd className="mono">{round.steps.filter((x) => x.stepRun?.stepName === s.stepRun?.stepName && toMs(x.stepRun?.startedAt) <= toMs(s.stepRun?.startedAt)).length - 1} of {ws.retries} used{ws.onFailure?.kind === OnFailureKind.REVISE && <span className="text-faint"> · then revise {ws.onFailure.reviseTarget}</span>}</dd>
          {s.heartbeats > 0n && <><dt className="text-faint">heartbeats</dt><dd className="mono text-live">{Number(s.heartbeats)}</dd></>}
        </dl>

        {(causedBy || caused) && (
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {causedBy && (
              <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.run.id, stepRunId: causedBy.stepRun?.id ?? "" }} search={(prev) => prev} className="flex items-center gap-1 rounded-md border border-bad/30 px-2 py-1 text-bad hover:border-bad">
                <CornerLeftUp className="size-3" /> answers {causedBy.stepRun?.stepName}/{Number(causedBy.stepRun?.attempt ?? 0)}'s revise
              </Link>
            )}
            {caused && (
              <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.run.id, stepRunId: caused.stepRun?.id ?? "" }} search={(prev) => prev} className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-muted hover:border-accent hover:text-text">
                <CornerRightDown className="size-3" /> sent the run back to {caused.stepRun?.stepName}/{Number(caused.stepRun?.attempt ?? 0)}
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
              {t === "transcript" && ws.kind !== StepKind.SKILL ? "output" : t}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-4 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-5">
        {tab === "transcript" && <Transcript folds={fold(activity.records)} status={activity.status} hasEarlier={activity.hasEarlier} onLoadEarlier={activity.loadEarlier} onExpand={activity.expand} />}
        {tab === "evidence" && <EvidencePanel s={s} run={run} />}
        {tab === "cost" && <CostPanel s={s} kind={ws.kind} />}
      </div>
    </div>
  );
}

function EvidencePanel({ s, run }: { s: StepRunDetail; run: ConsoleRun }) {
  const e = s.evidence;
  const status = s.stepRun?.status ?? StepRunStatus.UNSPECIFIED;
  if (!e || e.value.case === undefined) return <div className="text-xs text-faint">No evidence: the attempt {status === StepRunStatus.RUNNING ? "is still running" : `ended ${statusLabel[status]}`} and closed nothing.</div>;
  return (
    <div className="flex max-w-2xl flex-col gap-3 text-xs">
      <div className="rounded-md border border-border bg-surface p-3">
        <div className="mb-1 text-[10px] uppercase tracking-wide text-faint">kind</div>
        <div className="flex items-center gap-2 text-sm"><span className="mono">{evidenceLabel[e.kind]}</span><EvidenceChip s={s} run={run} /></div>
        <div className="mt-2 text-[11px] text-faint">verified by <span className="mono text-muted">{e.verifiedBy || "mill"}</span>{e.verifiedAt && <> at <span className="mono text-muted">{toDate(e.verifiedAt).toLocaleTimeString([], { hour12: false })}</span></>}</div>
      </div>
      {e.value.case === "verdict" && (
        <div className="rounded-md border border-border bg-surface p-3">
          <div className="mb-2 text-[10px] uppercase tracking-wide text-faint">findings</div>
          <ul className="space-y-1.5">
            {e.value.value.findings.map((f) => (
              <li key={f.criterion} className="flex gap-2">
                <Badge tone={f.severity === FindingSeverity.BLOCKING ? "bad" : "muted"}>{f.severity === FindingSeverity.BLOCKING ? "blocking" : "note"}</Badge>
                <span className="mono text-faint">{f.criterion}</span>
                <span>{f.summary}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 text-[11px] text-faint">also on the node as artifact <span className="mono">{s.stepRun?.stepName}-{Number(run.run.generation)}.{Number(s.stepRun?.attempt ?? 0)}.md</span></div>
        </div>
      )}
      {e.value.case === "exit" && e.output && (
        <pre className="mono rounded-md border border-border bg-bg p-3 text-muted">{e.output}</pre>
      )}
      <pre className="mono rounded-md border border-border bg-bg p-3 text-faint">{JSON.stringify(e, (_, v) => (typeof v === "bigint" ? String(v) : v), 2)}</pre>
    </div>
  );
}

const stepKindLabel: Partial<Record<StepKind, string>> = {
  [StepKind.CHECK]: "check",
  [StepKind.GATE]: "gate",
  [StepKind.PREPARATORY]: "preparatory",
};

function CostPanel({ s, kind }: { s: StepRunDetail; kind: StepKind }) {
  const t = tokens([s]);
  const rows = Object.entries(t);
  if (!rows.length) return <div className="text-xs text-faint">No model usage: a {stepKindLabel[kind] ?? "skill"} step spends no tokens.</div>;
  return (
    <table className="text-xs">
      <thead className="text-[10px] uppercase tracking-wide text-faint">
        <tr><th className="pr-6 text-left font-medium">model</th><th className="pr-6 text-right font-medium">input</th><th className="pr-6 text-right font-medium">output</th><th className="pr-6 text-right font-medium">cache read</th><th className="text-right font-medium">dollars</th></tr>
      </thead>
      <tbody className="mono">
        {rows.map(([m, v]) => (
          <tr key={m}>
            <td className="pr-6">{m}</td>
            <td className="pr-6 text-right">{fmtTokens(v.in)}</td>
            <td className="pr-6 text-right">{fmtTokens(v.out)}</td>
            <td className="pr-6 text-right">{fmtTokens(v.cache)}</td>
            <td className="text-right" title={v.priced ? undefined : "no dollar figure on this model — mill's rate table has no entry for it"}>
              {v.priced ? fmtUsd(v.usd) : <span className="text-faint">—</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
