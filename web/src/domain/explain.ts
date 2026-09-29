// `mill explain`, derived in the console from what the index can fetch:
// the run from Status, the current step from RunSummary.current_step, its
// latest attempt from the step runs, and the gate's title from skift. The
// sentence is mill's (internal/cli/read.go waitingOn); it is derived here
// so the index says what the CLI would say.
import { create } from "@bufbuild/protobuf";
import { EvidenceKind, ParkedReason, RunStatus, RunSummarySchema, StepRunStatus, VerdictDecision, type Run, type RunSummary, type Step, type StepRunDetail, type Workflow } from "@/gen/mill/v1/mill_pb";
import type { Node } from "@/gen/skift/v1/skift_pb";
import { stepRunsByName } from "./history";
import { rounds } from "./rounds";
import { toMs } from "./time";

export interface Explanation {
  step?: Step;
  latest?: StepRunDetail;
  attempts: number;
  retries: number;
  gate?: Node;
  parkedReason?: ParkedReason;
  waiting: string;
  // The three groups an index sorts by: what needs a person, what is
  // moving, what is not moving and should be.
  need: "person" | "moving" | "stalled" | "ended";
}

// A step's evidence kind, the way `mill explain` names it in the sentence.
export const evidenceLabel: Record<EvidenceKind, string> = {
  [EvidenceKind.UNSPECIFIED]: "unspecified",
  [EvidenceKind.COMMIT]: "commit",
  [EvidenceKind.EXIT]: "exit",
  [EvidenceKind.VERDICT]: "verdict",
  [EvidenceKind.STRUCTURED]: "structured",
  [EvidenceKind.URL]: "url",
  [EvidenceKind.STATUS]: "status",
  [EvidenceKind.ARTIFACT]: "artifact",
  [EvidenceKind.GATE]: "gate",
};

// A verdict's decision, the way the console names it in a sentence.
export const decisionLabel: Record<VerdictDecision, string> = {
  [VerdictDecision.UNSPECIFIED]: "unspecified",
  [VerdictDecision.APPROVE]: "approve",
  [VerdictDecision.REVISE]: "revise",
};

// The first step whose latest attempt is not closed, across every attempt,
// not only the live round: this is what RunSummary.current_step derives.
// Exported as a shim for callers that must synthesize a RunSummary until
// mill's real Inspect/GetRunByNode is wired in (docs/domain-model.md
// §Explanation names current_step as the input; this is how a caller
// without one yet gets it honestly).
export function firstOpenStep(workflow: Workflow, steps: StepRunDetail[]): { step: Step; latest?: StepRunDetail; attempts: number } | undefined {
  for (const ws of workflow.steps) {
    const all = stepRunsByName(steps, ws.name);
    const latest = all.at(-1);
    if (!latest || latest.stepRun?.status !== StepRunStatus.CLOSED) return { step: ws, latest, attempts: all.length };
  }
  return undefined;
}

// A RunSummary built via firstOpenStep, for callers that only have a Run
// and its step runs, not mill's own RunSummary. last_step/last_step_status
// mirror mill's own LastStep (internal/store/derive.go): whichever step run
// has the newest started_at, across every attempt. totals sums every step
// run's own totals, the same source domain/rounds.ts's sumTokens/sumUsd
// already read. rounds counts revise rounds the same way the client shows
// them everywhere else (domain/rounds.ts's rounds()), not mill's own
// feedback-table count, which has no client-visible equivalent.
export function toRunSummary(run: Run, workflow: Workflow, steps: StepRunDetail[]): RunSummary {
  const open = firstOpenStep(workflow, steps);
  const last = [...steps].sort((a, b) => toMs(a.stepRun?.startedAt) - toMs(b.stepRun?.startedAt)).at(-1);
  return create(RunSummarySchema, {
    run,
    currentStep: open?.step.name ?? "",
    currentAttempt: BigInt(open?.attempts ?? 0),
    lastStep: last?.stepRun?.stepName ?? "",
    lastStepStatus: last?.stepRun?.status ?? StepRunStatus.UNSPECIFIED,
    totals: steps.flatMap((s) => s.totals),
    rounds: BigInt(rounds(steps).length),
  });
}

// `superseded` says a later generation of the node exists, so this run's
// failure is answered and needs no one. Whether the node is still open is
// skift's fact (§Attention) and joins here when the node is read. `gate`
// is skift's Node for `summary.run.gate_node_id`, resolved by the caller;
// when it is unresolved (skift unreachable) the raw id is said instead of
// an empty string.
export function explain(summary: RunSummary, workflow: Workflow, steps: StepRunDetail[], gate?: Node, superseded = false): Explanation {
  const run = summary.run;
  const status = run?.status ?? RunStatus.UNSPECIFIED;
  const step = status === RunStatus.SELECTING ? undefined : workflow.steps.find((s) => s.name === summary.currentStep);
  const latest = step ? stepRunsByName(steps, step.name).at(-1) : undefined;
  const gateRef = gate?.reference || run?.gateNodeId || "?";
  const e: Explanation = {
    step,
    latest,
    attempts: Number(summary.currentAttempt),
    retries: step?.retries ?? 0,
    gate,
    parkedReason: run?.parkedReason,
    waiting: "",
    need: "moving",
  };
  switch (status) {
    case RunStatus.WAITING:
      e.waiting = `a human to answer gate ${gateRef}`;
      e.need = "person";
      break;
    case RunStatus.PARKED:
      e.waiting = run?.gateNodeId ? `a human to answer park gate ${gateRef}` : "a human to resume or restart it";
      e.need = "person";
      break;
    case RunStatus.SELECTING:
      e.waiting = "a workflow to be selected";
      e.need = "moving";
      break;
    case RunStatus.RUNNING:
      if (latest?.stepRun?.status === StepRunStatus.RUNNING) {
        e.waiting = `step ${step?.name} to produce ${evidenceLabel[step?.evidence ?? EvidenceKind.UNSPECIFIED]} evidence`;
        e.need = "moving";
      } else {
        e.waiting = `a worker to claim the node and resume at step ${step?.name ?? "?"}`;
        e.need = "stalled";
      }
      break;
    case RunStatus.STOPPED:
      // No worker holds the run: a cancel, a drain, a shutdown or a lost
      // lease let go of it, and the next claim resumes it where it stands.
      e.waiting = `a worker to claim the node and resume at step ${step?.name ?? "?"}`;
      e.need = "stalled";
      break;
    case RunStatus.FAILED:
      if (superseded) {
        e.waiting = `a later generation of ${run?.nodeRef ?? "?"} answered it`;
        e.need = "ended";
      } else {
        e.waiting = "a person to rerun or abandon it";
        e.need = "person";
      }
      break;
    default:
      e.waiting = "";
      e.need = "ended";
  }
  return e;
}

export const needLabel: Record<Explanation["need"], string> = {
  person: "needs a person",
  moving: "moving",
  stalled: "stalled",
  ended: "ended",
};

export const needOrder: Explanation["need"][] = ["person", "stalled", "moving", "ended"];

// Display label for a park reason, since ParkedReason is a wire enum and
// the sentence wants prose.
export const parkedReasonLabel: Record<ParkedReason, string> = {
  [ParkedReason.UNSPECIFIED]: "",
  [ParkedReason.RETRIES]: "retries exhausted",
  [ParkedReason.BUDGET]: "budget",
  [ParkedReason.DENIED]: "a denied gate",
  [ParkedReason.TIMEOUT]: "a timeout",
  [ParkedReason.REFUSED]: "a refused invariant",
};
