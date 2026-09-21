// `mill explain`, derived in the console from what the index can fetch:
// the run from Status, the current step from the workflow, its latest
// attempt from the step runs, and the gate's title from dagger. The
// sentence is mill's (internal/cli/read.go waitingOn); it is derived here
// so the index says what the CLI would say.
import type { Run, StepRun, WorkflowStep } from "@/fake/types";

export interface Explanation {
  step?: WorkflowStep;
  latest?: StepRun;
  attempts: number;
  retries: number;
  gate?: { id: string; reference: string; title: string };
  parkedReason?: string;
  waiting: string;
  // The three groups an index sorts by: what needs a person, what is
  // moving, what is not moving and should be.
  need: "person" | "moving" | "stalled" | "ended";
}

type GateLookup = (id: string) => { reference: string; title: string } | undefined;

// The first step whose latest attempt is not closed, as mill derives
// current_step: across every attempt, not only the live round.
export function currentStep(run: Run): { step: WorkflowStep; latest?: StepRun; attempts: number } | undefined {
  for (const ws of run.workflow.steps) {
    const all = run.step_runs.filter((s) => s.step_name === ws.name);
    const latest = all.at(-1);
    if (!latest || latest.status !== "closed") return { step: ws, latest, attempts: all.length };
  }
  return undefined;
}

// `superseded` says a later generation of the node exists, so this run's
// failure is answered and needs no one. Whether the node is still open is
// dagger's fact (§Attention) and joins here when the node is read.
export function explain(run: Run, gates: GateLookup, superseded = false): Explanation {
  const cur = run.status === "selecting" ? undefined : currentStep(run);
  const gate = run.gate_node_id ? { id: run.gate_node_id, ...(gates(run.gate_node_id) ?? { reference: run.gate_node_id, title: "" }) } : undefined;
  const e: Explanation = {
    step: cur?.step,
    latest: cur?.latest,
    attempts: cur?.attempts ?? 0,
    retries: cur?.step.retries ?? 0,
    gate,
    parkedReason: run.parked_reason,
    waiting: "",
    need: "moving",
  };
  switch (run.status) {
    case "waiting":
      e.waiting = `a person to answer gate ${gate?.reference ?? "?"}`;
      e.need = "person";
      break;
    case "parked":
      e.waiting = `a person to answer park gate ${gate?.reference ?? "?"}`;
      e.need = "person";
      break;
    case "selecting":
      e.waiting = "a workflow to be selected";
      e.need = "moving";
      break;
    case "running":
      if (cur?.latest?.status === "running") {
        e.waiting = `step ${cur.step.name} to produce ${cur.step.evidence} evidence`;
        e.need = "moving";
      } else {
        e.waiting = `a worker to claim the node and resume at step ${cur?.step.name ?? "?"}`;
        e.need = "stalled";
      }
      break;
    case "failed":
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
