// Builders for fake runs: a step run row is [step, attempt, status,
// startedAgo, endedAgo?, extra?] in minutes before NOW.
import { create } from "@bufbuild/protobuf";
import {
  RunSchema,
  RunStatus,
  ParkedReason,
  StepKind,
  StepRunStatus,
  Tier,
  type Workflow,
  type StepRunDetail,
} from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { fromMs } from "@/domain/time";
import { harnessChoice } from "@/domain/step";
import { feature, NOW, PROJECT, PROJECT_ID } from "./scripted-run";
import { attempt, node, opusTotals, sonnetTotals, type AttemptInput } from "./build";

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
