// Shared ADR-003-compliant constructors for the fake fixtures: every one of
// these wraps `create(XSchema, {...})` over a real generated message rather
// than restating its fields in a hand-rolled type. The fixtures in this
// directory (run.ts, activity.ts, sample-runs.ts, history.ts,
// attention.ts) compose these instead of building object literals shaped
// after mill.v1/skift.v1/harness.v1 messages directly.
import { create } from "@bufbuild/protobuf";
import { fromMs } from "@/domain/time";
import { harnessChoice } from "@/domain/step";
import type { ConsoleRun } from "@/domain/run";
import {
  type Evidence,
  EvidenceSchema,
  EvidenceKind,
  type Finding,
  FindingSchema,
  type FindingSeverity,
  type ModelTotals,
  ModelTotalsSchema,
  type Session,
  SessionSchema,
  type Step,
  StepSchema,
  type StepRun,
  StepRunSchema,
  type StepRunDetail,
  StepRunDetailSchema,
  StepKind,
  type StepRunStatus,
  type Verdict,
  VerdictSchema,
  type VerdictDecision,
  UsageSource,
  type Workflow,
  WorkflowSchema,
  Scope,
  OnFailureKind,
  RunSchema,
  RunStatus,
  ParkedReason,
  Tier,
} from "@/gen/mill/v1/mill_pb";
import {
  type ProcessExit,
  ProcessExitSchema,
  ExitReason,
} from "@/gen/harness/v1/harness_pb";
import {
  type Node,
  NodeSchema,
  type Project,
  ProjectSchema,
  type Hold,
  HoldSchema,
  Status,
  Priority,
  AssigneeKind,
} from "@/gen/skift/v1/skift_pb";
import { feature, NOW, PROJECT, PROJECT_ID } from "./scripted-run";

// --- harness.v1.ProcessExit -------------------------------------------------

export const exit = (status: number, reason: ExitReason = ExitReason.UNSPECIFIED, signal = 0): ProcessExit =>
  create(ProcessExitSchema, { status, signal, reason });

// --- mill.v1.Finding / Verdict ----------------------------------------------

export const finding = (criterion: string, severity: FindingSeverity, summary: string, location = ""): Finding =>
  create(FindingSchema, { criterion, severity, summary, location });

export const verdict = (decision: VerdictDecision, findings: Finding[] = []): Verdict =>
  create(VerdictSchema, { decision, findings });

// --- mill.v1.Evidence --------------------------------------------------------

interface EvidenceInput {
  stepRunId?: string;
  kind: EvidenceKind;
  value?: Evidence["value"];
  output?: string;
  verifiedBy?: string;
  verifiedAtMs?: number;
}

export const evidence = (o: EvidenceInput): Evidence =>
  create(EvidenceSchema, {
    stepRunId: o.stepRunId ?? "",
    kind: o.kind,
    value: o.value,
    output: o.output ?? "",
    verifiedBy: o.verifiedBy ?? "",
    verifiedAt: o.verifiedAtMs !== undefined ? fromMs(o.verifiedAtMs) : undefined,
  });

export const commitEvidence = (commit: string): Evidence =>
  evidence({ kind: EvidenceKind.COMMIT, value: { case: "commit", value: commit } });

export const exitEvidence = (status: number, output?: string): Evidence =>
  evidence({ kind: EvidenceKind.EXIT, value: { case: "exit", value: exit(status) }, output });

export const artifactEvidence = (digest: string): Evidence =>
  evidence({ kind: EvidenceKind.ARTIFACT, value: { case: "artifact", value: digest } });

export const verdictEvidence = (decision: VerdictDecision, findings: Finding[]): Evidence =>
  evidence({ kind: EvidenceKind.VERDICT, value: { case: "verdict", value: verdict(decision, findings) } });

export const urlEvidence = (url: string): Evidence =>
  evidence({ kind: EvidenceKind.URL, value: { case: "url", value: url } });

export const statusEvidence = (status: string): Evidence =>
  evidence({ kind: EvidenceKind.STATUS, value: { case: "status", value: status } });

export const gateEvidence = (nodeId: string): Evidence =>
  evidence({ kind: EvidenceKind.GATE, value: { case: "gate", value: nodeId } });

// --- mill.v1.ModelTotals ------------------------------------------------------

// A fixed fixture rate, not a model-keyed table: fake data only needs a
// plausible, always-priced dollar figure to exercise the $ | tokens switch,
// never a stand-in for mill's own rate table (docs/core-principles.md §3).
export const totals = (
  model: string,
  input: number,
  output: number,
  cacheRead = 0,
  cacheWrite = 0,
  source: UsageSource = UsageSource.SDK,
): ModelTotals =>
  create(ModelTotalsSchema, {
    model,
    inputTokens: BigInt(input),
    outputTokens: BigInt(output),
    cacheReadTokens: BigInt(cacheRead),
    cacheWriteTokens: BigInt(cacheWrite),
    source,
    usd: (input * 3 + output * 15 + cacheRead * 0.3) / 1_000_000,
    priced: true,
  });

export const sonnetTotals = (input: number, output: number, cacheRead = 0): ModelTotals[] => [
  totals("claude-sonnet-5", input, output, cacheRead),
];

export const opusTotals = (input: number, output: number, cacheRead = 0): ModelTotals[] => [
  totals("claude-opus-5", input, output, cacheRead),
];

// --- mill.v1.StepRun / Session / StepRunDetail -------------------------------

export interface AttemptInput {
  id: string;
  runId: string;
  stepName: string;
  attempt: number;
  kind: StepKind;
  status: StepRunStatus;
  startedAtMs: number;
  endedAtMs?: number;
  sessionId?: string;
  sessionName?: string;
  harness?: string;
  exit?: ProcessExit;
  feedbackFrom?: string;
  autoApproved?: boolean;
  baseCommit?: string;
  evidence?: Evidence;
  totals?: ModelTotals[];
  heartbeats?: number;
  gatewayTotals?: ModelTotals[];
}

export const attempt = (o: AttemptInput): StepRunDetail => {
  const stepRun: StepRun = create(StepRunSchema, {
    id: o.id,
    runId: o.runId,
    stepName: o.stepName,
    attempt: BigInt(o.attempt),
    kind: o.kind,
    sessionId: o.sessionId ?? "",
    status: o.status,
    exit: o.exit,
    feedbackFrom: o.feedbackFrom ?? "",
    autoApproved: o.autoApproved ?? false,
    startedAt: fromMs(o.startedAtMs),
    endedAt: o.endedAtMs !== undefined ? fromMs(o.endedAtMs) : undefined,
    baseCommit: o.baseCommit ?? "",
  });
  const session: Session | undefined = o.sessionId
    ? create(SessionSchema, {
        runId: o.runId,
        id: o.sessionId,
        name: o.sessionName ?? "",
        harness: o.harness ?? "",
        startedAt: fromMs(o.startedAtMs),
      })
    : undefined;
  return create(StepRunDetailSchema, {
    stepRun,
    evidence: o.evidence,
    session,
    totals: o.totals ?? [],
    heartbeats: BigInt(o.heartbeats ?? 0),
    gatewayTotals: o.gatewayTotals ?? [],
  });
};

// --- mill.v1.Step / Workflow --------------------------------------------------

export interface StepInput {
  name: string;
  kind: StepKind;
  session?: string;
  skillName?: string;
  evidence?: EvidenceKind;
  retries?: number;
  onFailureTarget?: string;
  model?: string;
  effort?: string;
}

export const step = (o: StepInput): Step => {
  const options: Record<string, string> = {};
  if (o.model) options.model = o.model;
  if (o.effort) options.effort = o.effort;
  return create(StepSchema, {
    name: o.name,
    kind: o.kind,
    session: o.session ?? "",
    skill: o.skillName ? { name: o.skillName, digest: "" } : undefined,
    evidence: o.evidence ?? EvidenceKind.UNSPECIFIED,
    harness: Object.keys(options).length ? { primary: { options } } : {},
    onFailure: o.onFailureTarget ? { kind: OnFailureKind.REVISE, reviseTarget: o.onFailureTarget } : undefined,
    retries: o.retries ?? 0,
    tokenBudget: 0n,
  });
};

export const workflow = (o: { id?: string; name: string; version: string; steps: Step[] }): Workflow =>
  create(WorkflowSchema, {
    id: o.id ?? "",
    name: o.name,
    version: o.version,
    scope: Scope.PROJECT,
    steps: o.steps,
    mcpServers: {},
  });

// --- skift.v1.Node / Project / Hold ------------------------------------------

export const hold = (by: string, reason: string, atMs: number): Hold =>
  create(HoldSchema, { by, reason, at: fromMs(atMs), group: "" });

export interface NodeInput {
  id: string;
  number: number;
  projectId?: string;
  parentId?: string;
  kind?: string;
  title: string;
  body?: string;
  status?: Status;
  priority?: Priority;
  assigneeKind?: AssigneeKind;
  assignee?: string;
  labels?: string[];
  reference: string;
  createdAtMs?: number;
  blocked?: boolean;
  ready?: boolean;
  claimed?: boolean;
  humanTouched?: boolean;
  hold?: Hold;
  held?: boolean;
  orgId?: string;
}

export const node = (o: NodeInput): Node =>
  create(NodeSchema, {
    id: o.id,
    number: BigInt(o.number),
    orgId: o.orgId ?? "org-1",
    projectId: o.projectId ?? "",
    parentId: o.parentId ?? "",
    kind: o.kind ?? "task",
    title: o.title,
    body: o.body ?? "",
    status: o.status ?? Status.OPEN,
    priority: o.priority ?? Priority.P2,
    assigneeKind: o.assigneeKind ?? AssigneeKind.UNSPECIFIED,
    assignee: o.assignee ?? "",
    labels: o.labels ?? [],
    contextId: "",
    createdAt: o.createdAtMs !== undefined ? fromMs(o.createdAtMs) : undefined,
    blocked: o.blocked ?? false,
    ready: o.ready ?? false,
    claimed: o.claimed ?? false,
    humanTouched: o.humanTouched ?? false,
    reference: o.reference,
    hold: o.hold,
    held: o.held ?? false,
  });

export interface ProjectInput {
  id: string;
  slug: string;
  title: string;
  vcsUrl?: string;
  orgId?: string;
  priority?: Priority;
  nodeCounter?: number;
}

export const project = (o: ProjectInput): Project =>
  create(ProjectSchema, {
    id: o.id,
    orgId: o.orgId ?? "org-1",
    slug: o.slug,
    title: o.title,
    priority: o.priority ?? Priority.P2,
    nodeCounter: BigInt(o.nodeCounter ?? 0),
    vcsUrl: o.vcsUrl ?? "",
  });

// --- fixture composition: a step run row is [step, attempt, status,
// startedAgo, endedAgo?, extra?] in minutes before NOW ---------------------

export const ago = (min: number) => NOW - min * 60_000;

export type Row = [string, number, StepRunStatus, number, number | undefined, Partial<AttemptInput>?];

export function build(runId: string, rows: Row[], wf: Workflow = feature, scale = 1): StepRunDetail[] {
  return rows.map(([stepName, attemptNum, status, start, end, extra], i) => {
    const ws = wf.steps.find((w) => w.name === stepName)!;
    const model = harnessChoice(ws).model === "opus" ? opusTotals : sonnetTotals;
    const totals =
      ws.kind === StepKind.SKILL
        ? model(Math.round((12_000 + i * 900) * scale), Math.round((2_000 + i * 300) * scale), Math.round(i * 8_000 * scale))
        : [];
    return attempt({
      id: `${runId.slice(-4)}-${String(i + 1).padStart(2, "0")}`,
      runId,
      stepName,
      attempt: attemptNum,
      kind: ws.kind,
      status,
      startedAtMs: ago(start),
      endedAtMs: end === undefined ? undefined : ago(end),
      sessionId: ws.session ? `${runId.slice(-4)}-${ws.session}` : undefined,
      sessionName: ws.session || undefined,
      totals,
      ...extra,
    });
  });
}

export interface MkInput {
  id: string;
  nodeRef: string;
  nodeNumber: number;
  nodeTitle: string;
  generation?: number;
  status: RunStatus;
  parkedReason?: ParkedReason;
  gateNodeId?: string;
  workerRef?: string;
  branch?: string;
  tier?: Tier;
  workflow?: Workflow;
  createdAtMs: number;
  endedAtMs?: number;
  stepRuns: StepRunDetail[];
}

export function mk(o: MkInput): ConsoleRun {
  const nodeId = `01M2Z6NODE00000000000000${String(o.nodeNumber).padStart(2, "0")}`;
  const wf = o.workflow ?? feature;
  const n = node({
    id: nodeId,
    number: o.nodeNumber,
    projectId: PROJECT_ID,
    title: o.nodeTitle,
    reference: o.nodeRef,
    createdAtMs: o.createdAtMs,
  });
  const r = create(RunSchema, {
    id: o.id,
    nodeId,
    nodeRef: o.nodeRef,
    generation: BigInt(o.generation ?? 1),
    workflowId: wf.id,
    status: o.status,
    parkedReason: o.parkedReason ?? ParkedReason.UNSPECIFIED,
    gateNodeId: o.gateNodeId ?? "",
    workerRef: o.workerRef ?? "",
    branch: o.branch ?? "",
    tier: o.tier ?? Tier.FEATURE,
    createdAt: fromMs(o.createdAtMs),
    endedAt: o.endedAtMs !== undefined ? fromMs(o.endedAtMs) : undefined,
  });
  return { run: r, node: n, project: PROJECT, workflow: wf, stepRuns: o.stepRuns };
}
