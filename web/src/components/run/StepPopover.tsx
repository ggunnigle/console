import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import type { Run } from "@/fake/types";
import type { Position } from "@/domain/rounds";
import { durationMs, fmtDuration } from "@/domain/rounds";
import { Badge, statusTone } from "@/components/ui/Badge";
import { StepGlyph } from "@/components/ui/StepGlyph";
import { useUnit } from "@/components/ui/unit";
import { EvidenceChip } from "./StepCard";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";

// One workflow step of one run, at a glance: what it is, how it went, every
// attempt with what closed it and what it cost, and the way to the step
// page. The same card opens from the strip on the index, the stepper on
// the run page, and anywhere else a step is a square or a pill.
export function StepPopover({ run, p }: { run: Run; p: Position }) {
  const ws = run.workflow.steps.find((w) => w.name === p.step)!;
  const attempts = run.step_runs.filter((s) => s.step_name === p.step).sort((a, b) => a.started_at.localeCompare(b.started_at));
  const { of, unit } = useUnit();
  return (
    <div>
      <div className="flex items-center gap-2">
        <StepGlyph kind={ws.kind} className="text-muted" />
        <span className="text-sm font-medium">{ws.name}</span>
        <Badge tone={statusTone(p.latest?.status ?? "")} dot={p.status === "running"}>{p.status === "not_started" ? "not started" : p.status}</Badge>
        <span className="ml-auto text-[11px] text-faint">step {run.workflow.steps.indexOf(ws) + 1} of {run.workflow.steps.length}</span>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
        {ws.skill && <><dt className="text-faint">skill</dt><dd className="mono truncate">{ws.skill}</dd></>}
        {ws.harness && <><dt className="text-faint">harness</dt><dd className="mono">{ws.harness.model}/{ws.harness.effort}</dd></>}
        <dt className="text-faint">closes on</dt>
        <dd><span className="mono">{ws.evidence}</span>{ws.on_failure && <span className="text-muted"> · on failure {ws.on_failure}</span>}</dd>
        <dt className="text-faint">tries</dt>
        <dd className="mono">{attempts.length} of {ws.retries + 1} allowed <span className="text-faint">· {ws.retries} retries</span></dd>
      </dl>
      {attempts.length > 0 && (
        <ol className="mt-2 divide-y divide-border border-t border-border">
          {attempts.map((s) => (
            <li key={s.id} className="flex items-center gap-2 py-1.5">
              <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.id, stepRunId: s.id }} className="mono w-6 shrink-0 text-faint hover:text-accent">#{s.attempt}</Link>
              <span className={cn("w-16 shrink-0", s.status === "failed" || s.status === "aborted" ? "text-bad" : s.status === "superseded" ? "text-superseded line-through" : s.status === "running" ? "text-live" : "text-ok")}>{s.status}</span>
              <span className="min-w-0 flex-1 truncate"><EvidenceChip s={s} run={run} /></span>
              <span className="mono shrink-0 text-faint">{fmtDuration(durationMs(s, NOW))}</span>
              {s.totals.length > 0 && <span className="mono w-12 shrink-0 text-right text-muted">{of([s])}</span>}
            </li>
          ))}
        </ol>
      )}
      <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-[11px]">
        <span className="text-faint">{unit === "usd" ? "dollars as mill reports them" : "tokens in + out"}</span>
        {p.latest && (
          <Link to="/runs/$id/steps/$stepRunId" params={{ id: run.id, stepRunId: p.latest.id }} className="flex items-center gap-1 text-muted hover:text-text">
            open step <ArrowUpRight className="size-3" />
          </Link>
        )}
      </div>
    </div>
  );
}
