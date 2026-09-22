import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { StepRunStatus, type OnFailure, OnFailureKind } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import type { Position } from "@/domain/rounds";
import { durationMs, fmtDuration, statusLabel } from "@/domain/rounds";
import { evidenceLabel } from "@/domain/explain";
import { harnessChoice } from "@/domain/step";
import { toMs } from "@/domain/time";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { useUnit } from "@/components/ui/unit";
import { EvidenceChip } from "./StepCard";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";

const onFailureLabel = (f: OnFailure | undefined): string | undefined => {
  if (!f || f.kind === OnFailureKind.UNSPECIFIED) return undefined;
  return f.kind === OnFailureKind.REVISE ? `revise ${f.reviseTarget}` : "park";
};

// One workflow step of one run, at a glance: what it is, how it went, every
// attempt with what closed it and what it cost, and the way to the step
// page. The same card opens from the strip on the index, the stepper on
// the run page, and anywhere else a step is a square or a pill.
export function StepPopover({ run, p }: { run: ConsoleRun; p: Position }) {
  const ws = run.workflow.steps.find((w) => w.name === p.step)!;
  const attempts = [...run.stepRuns.filter((s) => s.stepRun?.stepName === p.step)].sort((a, b) => toMs(a.stepRun?.startedAt) - toMs(b.stepRun?.startedAt));
  const { model, effort } = harnessChoice(ws);
  const onFailure = onFailureLabel(ws.onFailure);
  const { of, unit } = useUnit();
  return (
    <div>
      <div className="flex items-center gap-2">
        <StepGlyph kind={ws.kind} className="text-muted" />
        <span className="text-sm font-medium">{ws.name}</span>
        <Badge tone={statusTone(p.status)} dot={p.status === "running"}>{p.status === "not_started" ? "not started" : p.status}</Badge>
        <span className="ml-auto text-[11px] text-faint">step {run.workflow.steps.indexOf(ws) + 1} of {run.workflow.steps.length}</span>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
        {ws.skill && <><dt className="text-faint">skill</dt><dd className="mono truncate">{ws.skill.name}</dd></>}
        {model && <><dt className="text-faint">harness</dt><dd className="mono">{model}{effort && `/${effort}`}</dd></>}
        <dt className="text-faint">closes on</dt>
        <dd><span className="mono">{evidenceLabel[ws.evidence]}</span>{onFailure && <span className="text-muted"> · on failure {onFailure}</span>}</dd>
        <dt className="text-faint">tries</dt>
        <dd className="mono">{attempts.length} of {ws.retries + 1} allowed <span className="text-faint">· {ws.retries} retries</span></dd>
      </dl>
      {attempts.length > 0 && (
        <ol className="mt-2 divide-y divide-border border-t border-border">
          {attempts.map((s) => {
            const status = s.stepRun?.status ?? StepRunStatus.UNSPECIFIED;
            return (
              <li key={s.stepRun?.id} className="flex items-center gap-2 py-1.5">
                <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.run.id, stepRunId: s.stepRun?.id ?? "" }} className="mono w-6 shrink-0 text-faint hover:text-accent">#{Number(s.stepRun?.attempt ?? 0)}</Link>
                <span className={cn("w-16 shrink-0", status === StepRunStatus.FAILED || status === StepRunStatus.ABORTED ? "text-bad" : status === StepRunStatus.SUPERSEDED ? "text-superseded line-through" : status === StepRunStatus.RUNNING ? "text-live" : "text-ok")}>{statusLabel[status]}</span>
                <span className="min-w-0 flex-1 truncate"><EvidenceChip s={s} run={run} /></span>
                <span className="mono shrink-0 text-faint">{fmtDuration(durationMs(s, NOW))}</span>
                {s.totals.length > 0 && <span className="mono w-12 shrink-0 text-right text-muted">{of([s])}</span>}
              </li>
            );
          })}
        </ol>
      )}
      <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-[11px]">
        <span className="text-faint">{unit === "usd" ? "dollars as mill reports them" : "tokens in + out"}</span>
        {p.latest && (
          <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.run.id, stepRunId: p.latest.stepRun?.id ?? "" }} className="flex items-center gap-1 text-muted hover:text-text">
            open step <ArrowUpRight className="size-3" />
          </Link>
        )}
      </div>
    </div>
  );
}
