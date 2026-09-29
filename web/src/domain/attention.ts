// The inbox (docs/domain-model.md §Attention): every fact, in either
// service, that waits on a person. Not a new derivation for mill's half:
// a run needs a person exactly when the runs index says it does (explain),
// and the inbox is that set joined with skift's ready gates. If the feed
// and the inbox disagree about whether something needs you, one is wrong.
//
// Each item answers three questions: what is the ask, what is waiting
// behind it, and what happens when I answer. The ask is the gate's body,
// because mill writes every attempt into a park gate and a plan into a
// plan gate; the console reads it and adds nothing.
import { create } from "@bufbuild/protobuf";
import { RunStatus, RunSummarySchema, type RunSummary } from "@/gen/mill/v1/mill_pb";
import { ExitReason } from "@/gen/harness/v1/harness_pb";
import { AssigneeKind, Status, type Hold, type Node } from "@/gen/skift/v1/skift_pb";
import type { UndecodableWorkflow } from "@/gen/mill/v1/store_pb";
import type { ConsoleRun } from "./run";
import type { GateBundle } from "./gate";
import { toMs } from "./time";
import { explain, parkedReasonLabel, toRunSummary, type Explanation } from "./explain";

// docs/domain-model.md §Attention, over the generated messages alone: no
// screen shape, no explain(). This is the paper test's attention() in
// TypeScript, and it is what decides which gates, parked runs, failed runs
// and findings belong in the inbox at all; buildInbox (below) decorates
// each one with the console's own detail and adds the "stalled" case
// §Attention does not name.
export type AttentionKind = "gate" | "parked" | "failed" | "finding";

export interface AttentionItem {
  // A node id for a gate, a run id for a parked or failed run, a workflow
  // id for a finding — whatever the caller needs to look the item back up.
  id: string;
  kind: AttentionKind;
  since: number;
}

const attentionOrder: AttentionKind[] = ["gate", "parked", "failed", "finding"];

export function attention(nodes: Node[], runs: RunSummary[], findings: UndecodableWorkflow[]): AttentionItem[] {
  const items: AttentionItem[] = [];

  for (const n of nodes) {
    if (n.assigneeKind === AssigneeKind.USER && n.ready) items.push({ kind: "gate", id: n.id, since: toMs(n.createdAt) });
  }

  const latestGen = new Map<string, bigint>();
  for (const r of runs) {
    if (!r.run) continue;
    const seen = latestGen.get(r.run.nodeRef);
    if (seen === undefined || r.run.generation > seen) latestGen.set(r.run.nodeRef, r.run.generation);
  }
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  for (const r of runs) {
    const run = r.run;
    if (!run) continue;
    if (run.status === RunStatus.PARKED) items.push({ kind: "parked", id: run.id, since: toMs(run.createdAt) });
    if (run.status === RunStatus.FAILED && run.generation === latestGen.get(run.nodeRef) && nodeById.get(run.nodeId)?.status === Status.OPEN) {
      items.push({ kind: "failed", id: run.id, since: toMs(run.createdAt) });
    }
  }

  // UndecodableWorkflow carries no timestamp of its own (Status is a
  // snapshot, not a log); findings sort after every other kind regardless.
  for (const f of findings) items.push({ kind: "finding", id: f.workflowId, since: 0 });

  return items.sort((a, b) => attentionOrder.indexOf(a.kind) - attentionOrder.indexOf(b.kind) || a.since - b.since);
}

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
  // whose detail is the text, and skift requires one.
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

// The inbox screen: attention()'s membership and sort, decorated with the
// console's own detail (gate body, run explanation, verbs) and the
// "stalled" case §Attention does not name — a run marked running with no
// live attempt, which is an operational fact, not a person waiting.
export function buildInbox({ runs, gates, holds, findings }: Inputs): Item[] {
  const gateOf = (id: string) => gates.find((g) => g.node.id === id);
  const runById = new Map(runs.map((r) => [r.run.id, r]));
  const runByGateNodeId = new Map(runs.filter((r) => r.run.gateNodeId).map((r) => [r.run.gateNodeId, r]));
  const findingByWorkflowId = new Map(findings.map((f) => [f.finding.workflowId, f]));
  const superseded = (run: ConsoleRun) => runs.some((r) => r.node.reference === run.node.reference && r.run.generation > run.run.generation);
  const gateNodeOf = (run: ConsoleRun) => (run.run.gateNodeId ? gateOf(run.run.gateNodeId)?.node : undefined);
  const explainOf = (run: ConsoleRun) => explain(toRunSummary(run.run, run.workflow, run.stepRuns), run.workflow, run.stepRuns, gateNodeOf(run), superseded(run));

  const seenNodes = new Map<string, Node>();
  for (const g of gates) seenNodes.set(g.node.id, g.node);
  for (const r of runs) seenNodes.set(r.node.id, r.node);
  const runSummaries = runs.map((r) => create(RunSummarySchema, { run: r.run }));
  const rawFindings = findings.map((f) => f.finding);
  const membership = attention([...seenNodes.values()], runSummaries, rawFindings);

  const items: Item[] = [];

  for (const m of membership) {
    if (m.kind === "gate") {
      const gate = gateOf(m.id);
      if (!gate) continue;
      const run = runByGateNodeId.get(gate.node.id);
      const e = run ? explainOf(run) : undefined;
      const step = e?.step?.name ?? "?";
      items.push({
        id: gate.node.reference, kind: "gate", since: m.since, reference: gate.node.reference, title: gate.node.title, ask: gate.node.body,
        project: gate.project.slug, parent: gate.parent ? { reference: gate.parent.reference, title: gate.parent.title } : undefined, filedBy: gate.filedBy, run, e, resumes: run ? nextStep(run, step) : undefined,
        href: nodeHref(gate.node.reference),
        verbs: run
          ? [
              { id: "approve", label: "Approve", does: `completes ${gate.node.reference}; ${nextStep(run, step) === "done" ? "the run is done" : `the run continues at ${nextStep(run, step)}; anything you tell thicket rides along as an input it reads`}`, tone: "primary", text: "optional" },
              { id: "deny", label: "Deny", does: "drops the gate with your reason; the run fails and keeps its branch", tone: "danger", confirm: true, text: "required" },
            ]
          : [
              { id: "complete", label: "Answer", does: `completes ${gate.node.reference} with your answer as its result; whatever waits on it becomes ready and reads it`, tone: "primary", text: "required" },
              { id: "drop", label: "Drop", does: "drops the gate with your reason; nothing blocked by it is ever ready", tone: "danger", confirm: true, text: "required" },
            ],
      });
    } else if (m.kind === "parked") {
      const run = runById.get(m.id);
      if (!run) continue;
      const gate = run.run.gateNodeId ? gateOf(run.run.gateNodeId) : undefined;
      const e = explainOf(run);
      const step = e.step?.name ?? "?";
      items.push({
        id: gate ? gate.node.reference : run.run.id, kind: "parked", since: m.since, reference: gate ? gate.node.reference : run.node.reference, title: gate ? gate.node.title : run.node.title,
        ask: gate ? gate.node.body : `Generation ${Number(run.run.generation)} of ${run.node.reference} is parked: ${parkedReasonLabel[run.run.parkedReason] || "no reason given"}. It kept its lease's branch and can be resumed or restarted.`,
        project: gate ? gate.project.slug : run.project.slug, parent: gate?.parent ? { reference: gate.parent.reference, title: gate.parent.title } : undefined, filedBy: gate?.filedBy, run, e, resumes: step,
        href: gate ? nodeHref(gate.node.reference) : { to: "/runs/$id", params: { id: run.run.id } },
        verbs: [
          { id: "resume", label: "Resume", does: `${gate ? `completes ${gate.node.reference}; ` : ""}the run continues at ${step} with attempts reset${gate ? "; anything you tell thicket rides along as an input it reads" : ""}`, tone: "primary", text: gate ? "optional" : "none" },
          { id: "restart", label: "Restart", does: `abandons this generation and starts the next from the first step${gate ? "; the gate stays for the record" : ""}`, tone: "danger", confirm: true, text: "none" },
        ],
      });
    } else if (m.kind === "failed") {
      const run = runById.get(m.id);
      if (!run) continue;
      const e = explainOf(run);
      const step = e.step?.name ?? "?";
      const hold = holds[run.node.reference];
      const exit = e.latest?.stepRun?.exit;
      const reason = exit ? exitLabel(exit.status, exit.reason) : `${step} exhausted its retries`;
      items.push({
        id: run.run.id, kind: "failed", since: m.since, reference: run.node.reference, title: run.node.title,
        ask: `Generation ${run.run.generation} failed at \`${step}\`: ${reason}.${hold ? `\n\nMill held ${run.node.reference} so the next claim does not walk into the same failure: *${hold.reason}*. Release the hold once whatever was wrong is fixed.` : ""}`,
        project: run.project.slug, run, e, resumes: step, hold,
        href: { to: "/runs/$id", params: { id: run.run.id } },
        verbs: [
          { id: "rerun", label: `Rerun from ${step}`, does: `supersedes the failed span; the next claim resumes at ${step}`, tone: "primary", text: "none" },
          ...(hold ? [{ id: "unhold", label: "Release hold", does: `releases mill's hold on ${run.node.reference} with your reason; the node returns to the ready set`, tone: "neutral" as const, text: "required" as const }] : []),
        ],
      });
    } else if (m.kind === "finding") {
      const f = findingByWorkflowId.get(m.id);
      if (!f) continue;
      items.push({
        id: f.finding.workflowId, kind: "finding", since: f.since, reference: findingWorkflowName(f.finding), title: f.finding.workflowId, ask: f.finding.detail, project: "",
        href: { to: "/workflows" },
        verbs: [],
      });
    }
  }

  // Stalled: a run marked running with no live attempt. Not in §Attention
  // (it names no service fact the way gate/parked/failed/finding do), so
  // it is computed straight from explain() rather than through attention().
  for (const run of runs) {
    if (run.run.status !== RunStatus.RUNNING && run.run.status !== RunStatus.STOPPED) continue;
    const e = explainOf(run);
    if (e.need !== "stalled") continue;
    const step = e.step?.name ?? "?";
    const exit = e.latest?.stepRun?.exit;
    items.push({
      id: run.run.id, kind: "stalled", since: e.latest?.stepRun?.endedAt ? toMs(e.latest.stepRun.endedAt) : toMs(run.run.createdAt), reference: run.node.reference, title: run.node.title,
      ask: run.run.status === RunStatus.STOPPED
        ? `No worker holds the run: it stopped at \`${step}\`${exit ? ` (${exitLabel(exit.status, exit.reason)})` : ""}. Nothing here to press: the next worker to claim the node resumes at \`${step}\`. If \`${run.run.workerRef}\` is not coming back, that is the thing to fix.`
        : `The run is marked running but its last attempt of \`${step}\` was aborted: ${exit ? exitLabel(exit.status, exit.reason) : "no heartbeat"}. Nothing here to press: the lease expires on skift's timer and the next worker to claim the node resumes at \`${step}\`. If \`${run.run.workerRef}\` is not coming back, that is the thing to fix.`,
      project: run.project.slug, run, e, resumes: step,
      href: { to: "/runs/$id", params: { id: run.run.id } },
      verbs: [{ id: "cancel", label: "Cancel", does: "stops the run cleanly and leaves it resumable", tone: "neutral", confirm: true, text: "none" }],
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
