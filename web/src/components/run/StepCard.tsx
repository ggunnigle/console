import { Link, useNavigate } from "@tanstack/react-router";
import { GitCommit, ExternalLink, Hand, FileText, AlertTriangle } from "lucide-react";
import { create } from "@bufbuild/protobuf";
import { StepKind, StepRunStatus, VerdictDecision, FindingSeverity, type StepRunDetail } from "@/gen/mill/v1/mill_pb";
import { NodeSchema } from "@/gen/skift/v1/skift_pb";
import type { ConsoleRun } from "@/domain/run";
import { gateNodes } from "@/fake/sample-runs";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";
import { durationMs, fmtDuration, fmtTokens, fmtUsd, statusLabel, sumTokens, sumUsd } from "@/domain/rounds";
import { harnessChoice, exitReasonLabel, stepOf } from "@/domain/step";
import { useUnit } from "@/components/ui/unit";

export function EvidenceChip({ s, run, daggerReachable = true }: { s: StepRunDetail; run: ConsoleRun; daggerReachable?: boolean }) {
  const e = s.evidence;
  const stop = (ev: React.MouseEvent) => ev.stopPropagation();
  if (!e || e.value.case === undefined) {
    const exit = s.stepRun?.exit;
    if (s.stepRun?.status === StepRunStatus.FAILED && exit)
      return <span className="text-bad">exit {exit.status}{exitReasonLabel[exit.reason] ? ` · ${exitReasonLabel[exit.reason]}` : ""}</span>;
    return null;
  }
  switch (e.value.case) {
    case "commit":
      if (!daggerReachable)
        return <span className="mono flex items-center gap-1 text-muted"><GitCommit className="size-3" />{run.run.branch}</span>;
      return (
        <a href={`${run.project.vcsUrl}/commit/${e.value.value}`} onClick={stop} target="_blank" rel="noreferrer" className="mono flex items-center gap-1 text-muted hover:text-accent">
          <GitCommit className="size-3" />{e.value.value}<ExternalLink className="size-2.5 text-faint" />
        </a>
      );
    case "url":
      return (
        <a href={e.value.value} onClick={stop} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-muted hover:text-accent">
          PR #{e.value.value.split("/").pop()}<ExternalLink className="size-2.5 text-faint" />
        </a>
      );
    case "exit":
      return <span className={cn("mono", e.value.value.status === 0 ? "text-muted" : "text-bad")}>exit {e.value.value.status}</span>;
    case "artifact":
      return <span className="flex items-center gap-1 text-muted"><FileText className="size-3" />{e.value.value.slice(0, 14)}…</span>;
    case "verdict": {
      const v = e.value.value;
      const blocking = v.findings.filter((f) => f.severity === FindingSeverity.BLOCKING).length;
      return (
        <span className={cn("flex items-center gap-1", v.decision === VerdictDecision.APPROVE ? "text-ok" : "text-bad")}>
          {v.decision === VerdictDecision.REVISE && <AlertTriangle className="size-3" />}
          {v.decision === VerdictDecision.APPROVE ? "approve" : "revise"}
          {blocking > 0 && <span className="text-faint">· {blocking} blocking</span>}
        </span>
      );
    }
    case "gate": {
      // An evidence gate id can be any past gate a step waited on, not
      // necessarily the run's current gate, so it needs its own resolution
      // rather than shared.tsx's row-scoped gateOf.
      const g = gateNodes[e.value.value];
      const gate = g ? create(NodeSchema, { id: e.value.value, reference: g.reference, title: g.title }) : undefined;
      const label = s.stepRun?.autoApproved ? "auto-approved" : "gate";
      if (!gate)
        return <span className="flex items-center gap-1 text-muted"><Hand className="size-3" />{label}</span>;
      const [slug, number] = gate.reference.split("#");
      return (
        <Link to="/projects/$slug/nodes/$number" params={{ slug, number }} onClick={stop} className="flex items-center gap-1 text-muted hover:text-accent">
          <Hand className="size-3" />{label}
        </Link>
      );
    }
    case "status":
      return <span className="text-muted">{e.value.value}</span>;
    case "structured":
      return <span className="text-muted">structured</span>;
  }
}

// compact: the grid's cell. "narrow": a setup column, name and status only.
export function StepCard({ run, s, compact, dim, daggerReachable = true }: { run: ConsoleRun; s: StepRunDetail; compact?: boolean | "narrow"; dim?: boolean; daggerReachable?: boolean }) {
  const ws = stepOf(run.workflow, s.stepRun?.stepName ?? "");
  const { model, effort } = harnessChoice(ws);
  const u = useUnit();
  const tokens = sumTokens([s]);
  const usd = sumUsd([s]);
  const amount = tokens > 0 ? (u.unit === "usd" ? fmtUsd(usd) : `${fmtTokens(tokens)} tok`) : undefined;
  const amountHint = tokens > 0 && u.unit === "usd" && usd === undefined ? "no dollar figure on this step" : undefined;
  const status = s.stepRun?.status ?? StepRunStatus.UNSPECIFIED;
  const label = statusLabel[status];
  const navigate = useNavigate();
  // A div, not a link: the evidence chip inside is itself a link out.
  const go = () => navigate({ to: "/runs/$id/steps/$stepRunId", params: { id: run.run.id, stepRunId: s.stepRun?.id ?? "" }, search: (prev) => prev });
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={go}
      onKeyDown={(e) => { if (e.key === "Enter") go(); }}
      data-testid={`step-card-${s.stepRun?.id}`}
      className={cn(
        "group block cursor-pointer rounded-md border bg-surface transition-colors", compact ? "px-2 py-1.5 text-xs" : "px-3 py-2",
        " hover:border-accent focus:outline-none focus:ring-1 focus:ring-accent",
        status === StepRunStatus.RUNNING ? "border-live/50" : status === StepRunStatus.FAILED ? "border-bad/40" : "border-border",
        dim && "opacity-55 hover:opacity-100",
      )}
    >
      <div className="flex items-center gap-1.5">
        <StepGlyph kind={ws.kind} className="text-muted" />
        <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.run.id, stepRunId: s.stepRun?.id ?? "" }} search={(prev) => prev} onClick={(e) => e.stopPropagation()} className={cn("truncate font-medium hover:underline", status === StepRunStatus.SUPERSEDED && "line-through decoration-superseded")}>{s.stepRun?.stepName}</Link>
        <span className="mono text-[11px] text-faint">#{Number(s.stepRun?.attempt ?? 0)}</span>
        {!compact && <Badge tone={statusTone(label)} dot={status === StepRunStatus.RUNNING} className="ml-auto">{label}</Badge>}
      </div>
      {!compact && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {ws.skill && <span className="text-faint">skill <span className="mono text-muted">{ws.skill.name}</span></span>}
          {s.session?.name && <span className="hidden text-faint md:inline">session <span className="mono text-muted">{s.session.name}</span></span>}
          {model && <span className="mono hidden text-faint md:inline">{model}{effort && `/${effort}`}</span>}
          {/* A check, gate or preparatory step has no skill line; its evidence sits here instead. */}
          {ws.kind !== StepKind.SKILL && <EvidenceChip s={s} run={run} daggerReachable={daggerReachable} />}
          <span className="mono ml-auto text-faint" title={amountHint}>{fmtDuration(durationMs(s, Date.now()))}{amount && ` · ${amount}`}</span>
        </div>
      )}
      {(compact || ws.kind === StepKind.SKILL) && (
        <div className={cn("flex items-center gap-2 text-[11px]", compact ? "mt-1" : "mt-1.5")}>
          {compact && <Badge tone={statusTone(label)} dot={status === StepRunStatus.RUNNING}>{label}</Badge>}
          {compact !== "narrow" && <span className="min-w-0 truncate"><EvidenceChip s={s} run={run} daggerReachable={daggerReachable} /></span>}
        </div>
      )}
    </div>
  );
}
