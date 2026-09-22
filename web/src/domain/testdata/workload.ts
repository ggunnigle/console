// Loads docs/paper-test/workload.json and maps its flattened field names to
// real generated messages (create(XSchema, {...}), ADR-003), the same way
// web/src/fake's build.ts does for the fake fixtures — but standalone, so
// web/src/domain never imports from web/src/fake. Test-only: nothing outside
// web/src/domain/*.test.ts imports this module.
import { create } from "@bufbuild/protobuf";
import {
  type Evidence,
  EvidenceSchema,
  EvidenceKind,
  FindingSchema,
  FindingSeverity,
  type ModelTotals,
  ModelTotalsSchema,
  ParkedReason,
  type Run,
  RunSchema,
  RunStatus,
  type RunSummary,
  RunSummarySchema,
  Scope,
  type Step,
  StepSchema,
  type StepRun,
  StepRunSchema,
  type StepRunDetail,
  StepRunDetailSchema,
  StepKind,
  StepRunStatus,
  VerdictDecision,
  VerdictSchema,
  type Workflow,
  WorkflowSchema,
} from "@/gen/mill/v1/mill_pb";
import type { UndecodableWorkflow } from "@/gen/mill/v1/store_pb";
import {
  type ProcessExit,
  ProcessExitSchema,
  ExitReason,
} from "@/gen/harness/v1/harness_pb";
import {
  AssigneeKind,
  type Node,
  NodeSchema,
  Priority,
  type Project,
  ProjectSchema,
  Status,
} from "@/gen/dagger/v1/dagger_pb";
import { fromMs } from "@/domain/time";
import { toRunSummary } from "@/domain/explain";
import rawWorkload from "../../../../docs/paper-test/workload.json";

// --- the raw JSON's own shape, in derive.py's field names --------------------

interface RawProject {
  id: string;
  slug: string;
  title: string;
  priority: string;
  vcs_url: string;
}

interface RawNode {
  id: string;
  number: number;
  reference: string;
  project_id: string;
  parent_id: string;
  kind: string;
  title: string;
  status: string;
  assignee_kind: string;
  ready: boolean;
  blocked: boolean;
  claimed: boolean;
  held: boolean;
  created_at?: string;
}

interface RawRun {
  id: string;
  node_id: string;
  node_ref: string;
  generation: number;
  workflow_id: string;
  status: string;
  parked_reason?: string;
  gate_node_id?: string;
  worker_ref: string;
  created_at: string;
  ended_at: string | null;
}

interface RawWorkflow {
  id: string;
  name: string;
  steps: string[];
}

interface RawTotal {
  model: string;
  input_tokens: number;
  output_tokens: number;
}

interface RawFinding {
  severity: string;
  summary: string;
}

interface RawVerdict {
  decision: string;
  findings: RawFinding[];
}

interface RawExit {
  status: number;
  reason?: string;
}

interface RawEvidence {
  kind: string;
  commit?: string;
  verdict?: RawVerdict;
  exit?: RawExit;
  gate?: string;
}

interface RawStepRun {
  id: string;
  run_id: string;
  step_name: string;
  attempt: number;
  kind: string;
  status: string;
  feedback_from: string;
  started_at: string;
  ended_at: string | null;
  totals: RawTotal[];
  evidence?: RawEvidence;
  exit?: RawExit;
}

interface RawWorkload {
  projects: RawProject[];
  nodes: RawNode[];
  runs: RawRun[];
  workflows: RawWorkflow[];
  step_runs: RawStepRun[];
  status_findings: unknown[];
  now: string;
}

const raw = rawWorkload as RawWorkload;

// --- raw string -> generated enum ---------------------------------------

const statusOf: Record<string, Status> = { open: Status.OPEN, done: Status.DONE, dropped: Status.DROPPED };
const assigneeKindOf: Record<string, AssigneeKind> = { agent: AssigneeKind.AGENT, user: AssigneeKind.USER };
const priorityOf: Record<string, Priority> = { p0: Priority.P0, p1: Priority.P1, p2: Priority.P2, p3: Priority.P3, p4: Priority.P4 };
const runStatusOf: Record<string, RunStatus> = {
  selecting: RunStatus.SELECTING,
  running: RunStatus.RUNNING,
  waiting: RunStatus.WAITING,
  parked: RunStatus.PARKED,
  done: RunStatus.DONE,
  failed: RunStatus.FAILED,
  abandoned: RunStatus.ABANDONED,
};
const parkedReasonOf: Record<string, ParkedReason> = {
  retries: ParkedReason.RETRIES,
  budget: ParkedReason.BUDGET,
  denied: ParkedReason.DENIED,
  timeout: ParkedReason.TIMEOUT,
  refused: ParkedReason.REFUSED,
};
const stepRunStatusOf: Record<string, StepRunStatus> = {
  running: StepRunStatus.RUNNING,
  closed: StepRunStatus.CLOSED,
  failed: StepRunStatus.FAILED,
  aborted: StepRunStatus.ABORTED,
  superseded: StepRunStatus.SUPERSEDED,
};
const stepKindOf: Record<string, StepKind> = {
  skill: StepKind.SKILL,
  check: StepKind.CHECK,
  gate: StepKind.GATE,
  preparatory: StepKind.PREPARATORY,
};
const verdictDecisionOf: Record<string, VerdictDecision> = { approve: VerdictDecision.APPROVE, revise: VerdictDecision.REVISE };
const exitReasonOf: Record<string, ExitReason> = {
  refused: ExitReason.REFUSED,
  policy: ExitReason.POLICY,
  timeout: ExitReason.TIMEOUT,
  cancelled: ExitReason.CANCELLED,
  stalled: ExitReason.STALLED,
};

// The workload's severity strings ("high") don't match FindingSeverity's
// names; no spec asserts on a finding's severity directly, so blocking-ish
// words map to BLOCKING and everything else to NOTE, same as a reviewer's
// finding that couldn't be tied to a criterion (mill_pb.ts's own NOTE doc).
const findingSeverityOf = (s: string): FindingSeverity =>
  s === "blocking" || s === "high" ? FindingSeverity.BLOCKING : FindingSeverity.NOTE;

function buildExit(r?: RawExit): ProcessExit | undefined {
  if (!r) return undefined;
  return create(ProcessExitSchema, { status: r.status, signal: 0, reason: exitReasonOf[r.reason ?? ""] ?? ExitReason.UNSPECIFIED });
}

// Evidence.value.exit (what closed a check step) and StepRun.exit (how the
// harness process itself ended) are different fields on different messages;
// the workload's "exit" key nests under "evidence" for the former and sits
// at the step run's top level for the latter, and this loader keeps them apart.
function buildEvidence(r?: RawEvidence): Evidence | undefined {
  if (!r) return undefined;
  let value: Evidence["value"] = { case: undefined };
  if (r.kind === "commit" && r.commit !== undefined) {
    value = { case: "commit", value: r.commit };
  } else if (r.kind === "verdict" && r.verdict) {
    const findings = r.verdict.findings.map((f) => create(FindingSchema, { criterion: "", severity: findingSeverityOf(f.severity), summary: f.summary, location: "" }));
    value = { case: "verdict", value: create(VerdictSchema, { decision: verdictDecisionOf[r.verdict.decision] ?? VerdictDecision.UNSPECIFIED, findings }) };
  } else if (r.kind === "exit" && r.exit) {
    value = { case: "exit", value: buildExit(r.exit)! };
  } else if (r.kind === "gate" && r.gate !== undefined) {
    value = { case: "gate", value: r.gate };
  }
  return create(EvidenceSchema, { kind: EvidenceKind[r.kind.toUpperCase() as keyof typeof EvidenceKind] ?? EvidenceKind.UNSPECIFIED, value });
}

function buildStepRun(r: RawStepRun): StepRunDetail {
  const stepRun: StepRun = create(StepRunSchema, {
    id: r.id,
    runId: r.run_id,
    stepName: r.step_name,
    attempt: BigInt(r.attempt),
    kind: stepKindOf[r.kind] ?? StepKind.UNSPECIFIED,
    status: stepRunStatusOf[r.status] ?? StepRunStatus.UNSPECIFIED,
    exit: buildExit(r.exit),
    feedbackFrom: r.feedback_from,
    startedAt: fromMs(Date.parse(r.started_at)),
    endedAt: r.ended_at ? fromMs(Date.parse(r.ended_at)) : undefined,
  });
  const totals: ModelTotals[] = r.totals.map((t) =>
    create(ModelTotalsSchema, { model: t.model, inputTokens: BigInt(t.input_tokens), outputTokens: BigInt(t.output_tokens) }),
  );
  return create(StepRunDetailSchema, { stepRun, evidence: buildEvidence(r.evidence), totals });
}

function buildNode(r: RawNode): Node {
  return create(NodeSchema, {
    id: r.id,
    number: BigInt(r.number),
    projectId: r.project_id,
    parentId: r.parent_id,
    kind: r.kind,
    title: r.title,
    status: statusOf[r.status] ?? Status.UNSPECIFIED,
    assigneeKind: assigneeKindOf[r.assignee_kind] ?? AssigneeKind.UNSPECIFIED,
    createdAt: r.created_at ? fromMs(Date.parse(r.created_at)) : undefined,
    blocked: r.blocked,
    ready: r.ready,
    claimed: r.claimed,
    reference: r.reference,
    held: r.held,
  });
}

function buildRun(r: RawRun): Run {
  return create(RunSchema, {
    id: r.id,
    nodeId: r.node_id,
    nodeRef: r.node_ref,
    generation: BigInt(r.generation),
    workflowId: r.workflow_id,
    status: runStatusOf[r.status] ?? RunStatus.UNSPECIFIED,
    workerRef: r.worker_ref,
    parkedReason: r.parked_reason ? (parkedReasonOf[r.parked_reason] ?? ParkedReason.UNSPECIFIED) : ParkedReason.UNSPECIFIED,
    gateNodeId: r.gate_node_id ?? "",
    createdAt: fromMs(Date.parse(r.created_at)),
    endedAt: r.ended_at ? fromMs(Date.parse(r.ended_at)) : undefined,
  });
}

// RunSummary.current_step/current_attempt are mill's own derivation; explain()
// trusts them rather than recomputing, so the fixture populates them the same
// way mill would, via explain.ts's own toRunSummary shim, against the run's
// resolved workflow and step runs.
function buildRunSummary(r: RawRun, workflows: Record<string, Workflow>, stepRunsByRun: Record<string, StepRunDetail[]>): RunSummary {
  const run = buildRun(r);
  const workflow = workflows[r.workflow_id];
  const steps = stepRunsByRun[r.id] ?? [];
  return workflow ? toRunSummary(run, workflow, steps) : create(RunSummarySchema, { run, currentStep: "" });
}

// The workload names a workflow's steps but not each one's kind; inferred
// from the first step run recorded against that name, defaulting to SKILL
// (docs/domain-model.md §Step: most steps are skill steps).
function stepKindForName(name: string, stepRuns: RawStepRun[]): StepKind {
  const found = stepRuns.find((s) => s.step_name === name);
  return found ? (stepKindOf[found.kind] ?? StepKind.SKILL) : StepKind.SKILL;
}

function buildWorkflow(w: RawWorkflow, stepRuns: RawStepRun[]): Workflow {
  const steps: Step[] = w.steps.map((name) => create(StepSchema, { name, kind: stepKindForName(name, stepRuns) }));
  return create(WorkflowSchema, { id: w.id, name: w.name, scope: Scope.PROJECT, steps });
}

function buildProject(p: RawProject): Project {
  return create(ProjectSchema, { id: p.id, slug: p.slug, title: p.title, priority: priorityOf[p.priority] ?? Priority.UNSPECIFIED, vcsUrl: p.vcs_url });
}

const workflows: Record<string, Workflow> = Object.fromEntries(raw.workflows.map((w) => [w.id, buildWorkflow(w, raw.step_runs)]));
const stepRunsByRun: Record<string, StepRunDetail[]> = raw.step_runs.reduce<Record<string, StepRunDetail[]>>((m, s) => {
  (m[s.run_id] ??= []).push(buildStepRun(s));
  return m;
}, {});

export const workload = {
  project: buildProject(raw.projects[0]),
  nodes: raw.nodes.map(buildNode),
  runs: raw.runs.map((r) => buildRunSummary(r, workflows, stepRunsByRun)),
  workflows,
  stepRunsByRun,
  findings: [] as UndecodableWorkflow[],
  now: Date.parse(raw.now),
};
