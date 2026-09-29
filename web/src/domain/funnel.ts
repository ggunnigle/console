// docs/domain-model.md §Workflow funnel: per-version and per-step rollups
// over ListWorkflows, ListRuns, and Cost. Funnel counts (reached, died,
// retried, revises) come from Cost's StepCounts, never derived from Inspect
// per run — that is mill's own filed answer to "where did runs die".
import { RunStatus, type CostBucket, type RunSummary, type StepKind, type Workflow } from "@/gen/mill/v1/mill_pb";
import type { ListWorkflowsResponse } from "@/gen/mill/v1/store_pb";
import { toMs } from "./time";
import { sumTokens, sumUsd } from "./cost";

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

// Cost's by_workflow/by_step buckets key by `${name}@${the first 12 hex
// characters of version}`, not the full content hash and not the workflow
// id — confirmed against a real mill serve (by_run keys by node ref
// instead, which this module does not read).
function versionKey(name: string, version: string): string {
  return `${name}@${version.slice(0, 12)}`;
}

function durationMs(run: RunSummary): number {
  return toMs(run.run?.endedAt) - toMs(run.run?.createdAt);
}

export interface StepStats {
  name: string;
  kind: StepKind;
  reached: number;
  died: number;
  retried: number;
  revises: number;
  tokens: number;
  usd: number | undefined;
}

// Where one workflow version's runs died, step by step. byStepBuckets is
// the whole Cost response's by_step slice; only the buckets keyed under
// workflow's own version prefix are used.
export function stepStats(workflow: Workflow, byStepBuckets: CostBucket[]): StepStats[] {
  const prefix = versionKey(workflow.name, workflow.version);
  const byKey = new Map(byStepBuckets.map((b) => [b.key, b]));
  return workflow.steps.map((s) => {
    const bucket = byKey.get(`${prefix}/${s.name}`);
    const counts = bucket?.counts;
    return {
      name: s.name,
      kind: s.kind,
      reached: Number(counts?.reached ?? 0n),
      died: Number(counts?.died ?? 0n),
      retried: Number(counts?.retried ?? 0n),
      revises: Number(counts?.revises ?? 0n),
      tokens: sumTokens(bucket?.totals ?? []),
      usd: sumUsd(bucket?.totals ?? []),
    };
  });
}

export interface VersionStats {
  workflow: Workflow;
  runs: number;
  delivered: number;
  medianMs: number;
  tokens: number;
  usd: number | undefined;
  steps: StepStats[];
  // The step with the highest died count, or "—" when nothing died.
  diesAt: string;
}

// One row per workflow version: how many of the window's runs it saw, how
// many it delivered, how long that took, what it cost, and where the rest
// died. runs is every run ListRuns returned for the window, of any version;
// grouped here by run.workflowId against workflows[].id.
export function versionStats(
  workflows: Workflow[],
  runs: RunSummary[],
  byWorkflowBuckets: CostBucket[],
  byStepBuckets: CostBucket[],
): VersionStats[] {
  const runsByWorkflowId = new Map<string, RunSummary[]>();
  for (const r of runs) {
    if (!r.run) continue;
    const list = runsByWorkflowId.get(r.run.workflowId);
    if (list) list.push(r);
    else runsByWorkflowId.set(r.run.workflowId, [r]);
  }
  const tokensByKey = new Map(byWorkflowBuckets.map((b) => [b.key, sumTokens(b.totals)]));
  const usdByKey = new Map(byWorkflowBuckets.map((b) => [b.key, sumUsd(b.totals)]));

  return workflows.map((wf) => {
    const rs = runsByWorkflowId.get(wf.id) ?? [];
    const steps = stepStats(wf, byStepBuckets);
    const worst = steps.length ? steps.reduce((a, b) => (b.died > a.died ? b : a)) : undefined;
    return {
      workflow: wf,
      runs: rs.length,
      delivered: rs.filter((r) => r.run?.status === RunStatus.DONE).length,
      medianMs: median(rs.map(durationMs)),
      tokens: tokensByKey.get(versionKey(wf.name, wf.version)) ?? 0,
      usd: usdByKey.get(versionKey(wf.name, wf.version)),
      steps,
      diesAt: worst && worst.died > 0 ? worst.name : "—",
    };
  });
}

export interface Finding {
  workflowId: string;
  field: string;
  detail: string;
}

// A row per workflow definition ListWorkflows could not decode and left
// out, so a decode failure is visible rather than silently dropped (AC5).
export function findings(response: Pick<ListWorkflowsResponse, "findings">): Finding[] {
  return response.findings.map((f) => ({ workflowId: f.workflowId, field: f.field, detail: f.detail }));
}
