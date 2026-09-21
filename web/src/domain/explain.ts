// `mill explain`, derived in the console from what the index can fetch:
// the run from Status, the current step from the workflow, its latest
// attempt from the step runs, and the gate's title from dagger. The
// sentence is mill's (internal/cli/read.go waitingOn); it is derived here
// so the index says what the CLI would say.
import { EvidenceKind, ParkedReason, RunStatus, StepRunStatus, VerdictDecision, type Step, type StepRunDetail } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "./run";
import { stepRunsOf } from "./history";

export interface Explanation {
  step?: Step;
  latest?: StepRunDetail;
  attempts: number;
  retries: number;
  gate?: { id: string; reference: string; title: string };
  parkedReason?: ParkedReason;
  waiting: string;
  // The three groups an index sorts by: what needs a person, what is
  // moving, what is not moving and should be.
  need: "person" | "moving" | "stalled" | "ended";
}

type GateLookup = (id: string) => { reference: string; title: string } | undefined;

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

// The first step whose latest attempt is not closed, as mill derives
// current_step: across every attempt, not only the live round.
export function currentStep(run: ConsoleRun): { step: Step; latest?: StepRunDetail; attempts: number } | undefined {
  for (const ws of run.workflow.steps) {
    const all = stepRunsOf(run, ws.name);
    const latest = all.at(-1);
    if (!latest || latest.stepRun?.status !== StepRunStatus.CLOSED) return { step: ws, latest, attempts: all.length };
  }
  return undefined;
}

// `superseded` says a later generation of the node exists, so this run's
// failure is answered and needs no one. Whether the node is still open is
// dagger's fact (§Attention) and joins here when the node is read.
export function explain(run: ConsoleRun, gates: GateLookup, superseded = false): Explanation {
  const status = run.run.status;
  const cur = status === RunStatus.SELECTING ? undefined : currentStep(run);
  const gateNodeId = run.run.gateNodeId;
  const gate = gateNodeId ? { id: gateNodeId, ...(gates(gateNodeId) ?? { reference: gateNodeId, title: "" }) } : undefined;
  const e: Explanation = {
    step: cur?.step,
    latest: cur?.latest,
    attempts: cur?.attempts ?? 0,
    retries: cur?.step.retries ?? 0,
    gate,
    parkedReason: run.run.parkedReason,
    waiting: "",
    need: "moving",
  };
  switch (status) {
    case RunStatus.WAITING:
      e.waiting = `a person to answer gate ${gate?.reference ?? "?"}`;
      e.need = "person";
      break;
    case RunStatus.PARKED:
      e.waiting = `a person to answer park gate ${gate?.reference ?? "?"}`;
      e.need = "person";
      break;
    case RunStatus.SELECTING:
      e.waiting = "a workflow to be selected";
      e.need = "moving";
      break;
    case RunStatus.RUNNING:
      if (cur?.latest?.stepRun?.status === StepRunStatus.RUNNING) {
        e.waiting = `step ${cur.step.name} to produce ${evidenceLabel[cur.step.evidence]} evidence`;
        e.need = "moving";
      } else {
        e.waiting = `a worker to claim the node and resume at step ${cur?.step.name ?? "?"}`;
        e.need = "stalled";
      }
      break;
    case RunStatus.FAILED:
      if (superseded) {
        e.waiting = "";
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
