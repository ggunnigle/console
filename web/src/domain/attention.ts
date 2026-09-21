// The inbox (docs/domain-model.md §Attention): every fact, in either
// service, that waits on a person. Not a new derivation for mill's half:
// a run needs a person exactly when the runs index says it does (explain),
// and the inbox is that set joined with dagger's ready gates. If the feed
// and the inbox disagree about whether something needs you, one is wrong.
//
// Each item answers three questions: what is the ask, what is waiting
// behind it, and what happens when I answer. The ask is the gate's body,
// because mill writes every attempt into a park gate and a plan into a
// plan gate; the console reads it and adds nothing.
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import { ExitReason } from "@/gen/harness/v1/harness_pb";
import type { Hold } from "@/gen/dagger/v1/dagger_pb";
import type { UndecodableWorkflow } from "@/gen/mill/v1/store_pb";
import type { ConsoleRun } from "./run";
import type { GateBundle } from "./gate";
import { toMs } from "./time";
import { explain, type Explanation } from "./explain";

export type ItemKind = "gate" | "parked" | "failed" | "stalled" | "finding";

export interface Verb {
  id: string;
  label: string;
  // What the service does when this is pressed, in the service's terms.
  does: string;
  tone: "primary" | "danger" | "neutral";
  confirm?: boolean;
  // What the text field is to this verb: the body it sends, a body it may
  // send, or nothing. A gate's result is an input to whatever the gate
  // blocks (mill renders predecessors' results into the next prompt), so
  // a note on approve is read by the step that resumes; a denial is a drop
  // whose detail is the text, and dagger requires one.
  text: "required" | "optional" | "none";
}

export interface Item {
  // The address: a gate's reference, a run id, or a finding id.
  id: string;
  kind: ItemKind;
  // ms since epoch: when the item's clock started (the gate's created_at,
  // or the run's ended/created moment).
  since: number;
  reference: string;
  title: string;
  // Markdown: a gate's body, or the sentence the console can say when
  // there is no gate.
  ask: string;
  project: string;
  parent?: { reference: string; title: string };
  filedBy?: string;
  run?: ConsoleRun;
  e?: Explanation;
  // The step the run continues at once the item is answered.
  resumes?: string;
  hold?: Hold;
  verbs: Verb[];
  // Where the item's subject lives.
  href: { to: string; params?: Record<string, string> };
}

export const kindOrder: ItemKind[] = ["gate", "parked", "failed", "stalled", "finding"];

export const kindLabel: Record<ItemKind, string> = {
  gate: "gates",
  parked: "parked runs",
  failed: "failed runs",
  stalled: "stalled runs",
  finding: "workflows mill could not load",
};

// One sentence per kind: why this is here and what clears it.
export const kindRule: Record<ItemKind, string> = {
  gate: "a node only a person can complete, ready now; leaves when it is completed, dropped, held or blocked",
  parked: "the circuit breaker tripped and the run released its lease; leaves when the run is resumed or restarted",
  failed: "the latest generation of an open node ended badly; leaves when it is rerun or the node closes",
  stalled: "a run marked running with no live attempt; leaves when a worker claims the node again",
  finding: "a workflow mill could not decode; leaves when the next Status does not carry it",
};

// mill.v1.UndecodableWorkflow carries no timestamp of its own (Status is a
// snapshot, not a log); `since` is when the console first saw this row
// undecodable, tracked apart from the wire message.
export interface Finding {
  finding: UndecodableWorkflow;
  since: number;
}

// The workflow's name, read out of the row id mill wrote it under: a
// source path with an optional content pin, `workflows/hotfix.yaml@sha`.
export const findingWorkflowName = (f: UndecodableWorkflow): string =>
  f.workflowId.replace(/^.*\//, "").replace(/\.ya?ml(@.*)?$/, "");

// A step's exit, the way the inbox names it in a sentence. ProcessExit
// carries a status and an ExitReason enum, never free text, so a reason
// the enum has no name for is said as its bare exit status.
const exitReasonLabel: Partial<Record<ExitReason, string>> = {
  [ExitReason.REFUSED]: "the harness refused to start",
  [ExitReason.POLICY]: "the step's options were rejected",
  [ExitReason.TIMEOUT]: "it timed out",
  [ExitReason.CANCELLED]: "it was cancelled",
  [ExitReason.STALLED]: "it stalled and was killed",
};

const exitLabel = (status: number, reason: ExitReason): string => exitReasonLabel[reason] ?? `exit ${status}`;

interface Inputs {
  runs: ConsoleRun[];
  gates: GateBundle[];
  holds: Record<string, Hold>;
  findings: Finding[];
}

const nodeHref = (reference: string) => {
  const [slug, number] = reference.split("#");
  return { to: "/projects/$slug/nodes/$number", params: { slug, number } };
};

export function attention({ runs, gates, holds, findings }: Inputs): Item[] {
  const gateOf = (id: string) => gates.find((g) => g.node.id === id);
  const superseded = (run: ConsoleRun) => runs.some((r) => r.node.reference === run.node.reference && r.run.generation > run.run.generation);
  const items: Item[] = [];
  const gatesSeen = new Set<string>();

  for (const run of runs) {
    const e = explain(run, (id) => { const g = gateOf(id); return g ? { reference: g.node.reference, title: g.node.title } : undefined; }, superseded(run));
    if (e.need !== "person" && e.need !== "stalled") continue;
    const gate = run.run.gateNodeId ? gateOf(run.run.gateNodeId) : undefined;
    const step = e.step?.name ?? "?";
    if (run.run.status === RunStatus.WAITING && gate) {
      gatesSeen.add(gate.node.id);
      items.push({
        id: gate.node.reference, kind: "gate", since: toMs(gate.node.createdAt), reference: gate.node.reference, title: gate.node.title, ask: gate.node.body,
        project: gate.project.slug, parent: gate.parent ? { reference: gate.parent.reference, title: gate.parent.title } : undefined, filedBy: gate.filedBy, run, e, resumes: nextStep(run, step),
        href: nodeHref(gate.node.reference),
        verbs: [
          { id: "approve", label: "Approve", does: `completes ${gate.node.reference}; ${nextStep(run, step) === "done" ? "the run is done" : `the run continues at ${nextStep(run, step)}; anything you tell thicket rides along as an input it reads`}`, tone: "primary", text: "optional" },
          { id: "deny", label: "Deny", does: "drops the gate with your reason; the run fails and keeps its branch", tone: "danger", confirm: true, text: "required" },
        ],
      });
    } else if (run.run.status === RunStatus.PARKED && gate) {
      gatesSeen.add(gate.node.id);
      items.push({
        id: gate.node.reference, kind: "parked", since: toMs(gate.node.createdAt), reference: gate.node.reference, title: gate.node.title, ask: gate.node.body,
        project: gate.project.slug, parent: gate.parent ? { reference: gate.parent.reference, title: gate.parent.title } : undefined, filedBy: gate.filedBy, run, e, resumes: step,
        href: nodeHref(gate.node.reference),
        verbs: [
          { id: "resume", label: "Resume", does: `completes ${gate.node.reference}; the run continues at ${step} with attempts reset; anything you tell thicket rides along as an input it reads`, tone: "primary", text: "optional" },
          { id: "restart", label: "Restart", does: "abandons this generation and starts the next from the first step; the gate stays for the record", tone: "danger", confirm: true, text: "none" },
        ],
      });
    } else if (run.run.status === RunStatus.FAILED) {
      const hold = holds[run.node.reference];
      const exit = e.latest?.stepRun?.exit;
      const reason = exit ? exitLabel(exit.status, exit.reason) : `${step} exhausted its retries`;
      items.push({
        id: run.run.id, kind: "failed", since: run.run.endedAt ? toMs(run.run.endedAt) : toMs(run.run.createdAt), reference: run.node.reference, title: run.node.title,
        ask: `Generation ${run.run.generation} failed at \`${step}\`: ${reason}.${hold ? `\n\nMill held ${run.node.reference} so the next claim does not walk into the same failure: *${hold.reason}*. Release the hold once whatever was wrong is fixed.` : ""}`,
        project: run.project.slug, run, e, resumes: step, hold,
        href: { to: "/runs/$id", params: { id: run.run.id } },
        verbs: [
          { id: "rerun", label: `Rerun from ${step}`, does: `supersedes the failed span; the next claim resumes at ${step}`, tone: "primary", text: "none" },
          ...(hold ? [{ id: "unhold", label: "Release hold", does: `releases mill's hold on ${run.node.reference} with your reason; the node returns to the ready set`, tone: "neutral" as const, text: "required" as const }] : []),
        ],
      });
    } else if (e.need === "stalled") {
      const exit = e.latest?.stepRun?.exit;
      items.push({
        id: run.run.id, kind: "stalled", since: e.latest?.stepRun?.endedAt ? toMs(e.latest.stepRun.endedAt) : toMs(run.run.createdAt), reference: run.node.reference, title: run.node.title,
        ask: `The run is marked running but its last attempt of \`${step}\` was aborted: ${exit ? exitLabel(exit.status, exit.reason) : "no heartbeat"}. Nothing here to press: the lease expires on dagger's timer and the next worker to claim the node resumes at \`${step}\`. If \`${run.run.workerRef}\` is not coming back, that is the thing to fix.`,
        project: run.project.slug, run, e, resumes: step,
        href: { to: "/runs/$id", params: { id: run.run.id } },
        verbs: [{ id: "cancel", label: "Cancel", does: "stops the run cleanly and leaves it resumable", tone: "neutral", confirm: true, text: "none" }],
      });
    }
  }

  // Gates no run is behind: an agent asked on its own.
  for (const gate of gates) {
    if (gatesSeen.has(gate.node.id)) continue;
    items.push({
      id: gate.node.reference, kind: "gate", since: toMs(gate.node.createdAt), reference: gate.node.reference, title: gate.node.title, ask: gate.node.body,
      project: gate.project.slug, parent: gate.parent ? { reference: gate.parent.reference, title: gate.parent.title } : undefined, filedBy: gate.filedBy,
      href: nodeHref(gate.node.reference),
      verbs: [
        { id: "complete", label: "Answer", does: `completes ${gate.node.reference} with your answer as its result; whatever waits on it becomes ready and reads it`, tone: "primary", text: "required" },
        { id: "drop", label: "Drop", does: "drops the gate with your reason; nothing blocked by it is ever ready", tone: "danger", confirm: true, text: "required" },
      ],
    });
  }

  for (const f of findings) {
    items.push({
      id: f.finding.workflowId, kind: "finding", since: f.since, reference: findingWorkflowName(f.finding), title: f.finding.workflowId, ask: f.finding.detail, project: "",
      href: { to: "/workflows" },
      verbs: [],
    });
  }

  return items.sort((a, b) => kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind) || a.since - b.since);
}

// The step after the one a gate closes, in the run's workflow.
function nextStep(run: ConsoleRun, gateStep: string): string {
  const steps = run.workflow.steps;
  const i = steps.findIndex((s) => s.name === gateStep);
  return i >= 0 && i + 1 < steps.length ? steps[i + 1].name : "done";
}

export const count = (items: Item[]) => items.filter((i) => i.verbs.some((v) => v.tone === "primary")).length;
