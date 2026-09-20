import { Link, useNavigate } from "@tanstack/react-router";
import { GitCommit, ExternalLink, Hand, FileText, AlertTriangle } from "lucide-react";
import type { Run, StepRun } from "@/fake/types";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { cn } from "@/components/ui/cn";
import { durationMs, fmtDuration, fmtTokens, sumTokens } from "@/domain/rounds";
import { NOW } from "@/fake/run";

export function EvidenceChip({ s, run }: { s: StepRun; run: Run }) {
  const e = s.evidence;
  if (!e) {
    if (s.status === "failed" && s.exit) return <span className="text-bad">exit {s.exit.status}{s.exit.reason ? ` · ${s.exit.reason}` : ""}</span>;
    return null;
  }
  const stop = (ev: React.MouseEvent) => ev.stopPropagation();
  switch (e.kind) {
    case "commit":
      return (
        <a href={`${run.vcs_url}/commit/${e.commit}`} onClick={stop} target="_blank" rel="noreferrer" className="mono flex items-center gap-1 text-muted hover:text-accent">
          <GitCommit className="size-3" />{e.commit}<ExternalLink className="size-2.5 text-faint" />
        </a>
      );
    case "url":
      return (
        <a href={e.url} onClick={stop} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-muted hover:text-accent">
          PR #{e.url.split("/").pop()}<ExternalLink className="size-2.5 text-faint" />
        </a>
      );
    case "exit":
      return <span className={cn("mono", e.status === 0 ? "text-muted" : "text-bad")}>exit {e.status}</span>;
    case "artifact":
      return <span className="flex items-center gap-1 text-muted"><FileText className="size-3" />{e.path ?? e.digest.slice(0, 14) + "…"}</span>;
    case "verdict":
      return (
        <span className={cn("flex items-center gap-1", e.decision === "approve" ? "text-ok" : "text-bad")}>
          {e.decision === "revise" && <AlertTriangle className="size-3" />}
          {e.decision}
          {e.findings.filter((f) => f.severity === "blocking").length > 0 && <span className="text-faint">· {e.findings.filter((f) => f.severity === "blocking").length} blocking</span>}
        </span>
      );
    case "gate":
      return (
        <Link to="/projects/$slug/nodes/$number" params={{ slug: run.project_slug, number: "13" }} onClick={stop} className="flex items-center gap-1 text-muted hover:text-accent">
          <Hand className="size-3" />{e.auto ? "auto-approved" : "gate"}
        </Link>
      );
    case "status":
      return <span className="text-muted">{e.status}</span>;
  }
}

// compact: the grid's cell. "narrow": a setup column, name and status only.
export function StepCard({ run, s, compact, dim }: { run: Run; s: StepRun; compact?: boolean | "narrow"; dim?: boolean }) {
  const ws = run.workflow.steps.find((w) => w.name === s.step_name)!;
  const tokens = sumTokens([s]);
  const navigate = useNavigate();
  // A div, not a link: the evidence chip inside is itself a link out.
  const go = () => navigate({ to: "/runs/$id/steps/$stepRunId", params: { id: run.id, stepRunId: s.id }, search: (prev) => prev });
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={go}
      onKeyDown={(e) => { if (e.key === "Enter") go(); }}
      data-testid={`step-card-${s.id}`}
      className={cn(
        "group block cursor-pointer rounded-md border bg-surface transition-colors", compact ? "px-2 py-1.5 text-xs" : "px-3 py-2",
        " hover:border-accent focus:outline-none focus:ring-1 focus:ring-accent",
        s.status === "running" ? "border-live/50" : s.status === "failed" ? "border-bad/40" : "border-border",
        dim && "opacity-55 hover:opacity-100",
      )}
    >
      <div className="flex items-center gap-1.5">
        <StepGlyph kind={s.kind} className="text-muted" />
        <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.id, stepRunId: s.id }} search={(prev) => prev} onClick={(e) => e.stopPropagation()} className={cn("truncate font-medium hover:underline", s.status === "superseded" && "line-through decoration-superseded")}>{s.step_name}</Link>
        <span className="mono text-[11px] text-faint">#{s.attempt}</span>
        {!compact && <Badge tone={statusTone(s.status)} dot={s.status === "running"} className="ml-auto">{s.status}</Badge>}
      </div>
      {!compact && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {ws.skill && <span className="text-faint">skill <span className="mono text-muted">{ws.skill}</span></span>}
          {s.session_name && <span className="hidden text-faint md:inline">session <span className="mono text-muted">{s.session_name}</span></span>}
          {ws.harness && <span className="mono hidden text-faint md:inline">{ws.harness.model}/{ws.harness.effort}</span>}
          {/* A check, gate or preparatory step has no skill line; its evidence sits here instead. */}
          {s.kind !== "skill" && <EvidenceChip s={s} run={run} />}
          <span className="mono ml-auto text-faint">{fmtDuration(durationMs(s, NOW))}{tokens > 0 && ` · ${fmtTokens(tokens)} tok`}</span>
        </div>
      )}
      {(compact || s.kind === "skill") && (
        <div className={cn("flex items-center gap-2 text-[11px]", compact ? "mt-1" : "mt-1.5")}>
          {compact && <Badge tone={statusTone(s.status)} dot={s.status === "running"}>{s.status}</Badge>}
          {compact !== "narrow" && <span className="min-w-0 truncate"><EvidenceChip s={s} run={run} /></span>}
        </div>
      )}
    </div>
  );
}
