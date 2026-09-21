// Builders for fake runs: a step run row is [step, attempt, status,
// startedAgo, endedAgo?, extra?] in minutes before NOW.
import type { Run, StepRun, StepRunStatus, ModelTotals, Workflow } from "./types";
import { feature, NOW } from "./run";

export const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

// The fake service's rate table, per million tokens. It lives here, in the
// stand-in for mill, and nowhere in the console.
const rates: Record<string, { in: number; out: number; cache: number }> = {
  "claude-sonnet-5": { in: 3, out: 15, cache: 0.3 },
  "claude-opus-5": { in: 15, out: 75, cache: 1.5 },
};
export const priced = (t: Omit<ModelTotals, "usd">): ModelTotals => {
  const r = rates[t.model];
  return { ...t, usd: r ? (t.input_tokens * r.in + t.output_tokens * r.out + t.cache_read_tokens * r.cache) / 1_000_000 : undefined };
};
export const sonnet = (i: number, o: number, cr = 0): ModelTotals[] => [
  priced({ model: "claude-sonnet-5", input_tokens: i, output_tokens: o, cache_read_tokens: cr, cache_write_tokens: 0 }),
];
export const opus = (i: number, o: number, cr = 0): ModelTotals[] => [
  priced({ model: "claude-opus-5", input_tokens: i, output_tokens: o, cache_read_tokens: cr, cache_write_tokens: 0 }),
];

export type Row = [string, number, StepRunStatus, number, number | undefined, Partial<StepRun>?];

export function build(runId: string, rows: Row[], workflow: Workflow = feature, scale = 1): StepRun[] {
  return rows.map(([step_name, attempt, status, start, end, extra], i) => {
    const ws = workflow.steps.find((w) => w.name === step_name)!;
    const model = ws.harness?.model === "opus" ? opus : sonnet;
    const totals = ws.kind === "skill" ? model(Math.round((12_000 + i * 900) * scale), Math.round((2_000 + i * 300) * scale), Math.round(i * 8_000 * scale)) : [];
    return {
      id: `${runId.slice(-4)}-${String(i + 1).padStart(2, "0")}`,
      run_id: runId,
      step_name,
      attempt,
      kind: ws.kind,
      status,
      started_at: ago(start),
      ended_at: end === undefined ? undefined : ago(end),
      totals,
      heartbeats: 0,
      session_id: ws.session ? `${runId.slice(-4)}-${ws.session}` : undefined,
      session_name: ws.session,
      ...extra,
    };
  });
}

export function mk(o: Omit<Run, "workflow" | "vcs_url" | "project_slug" | "tier" | "generation" | "node_id"> & Partial<Pick<Run, "generation" | "tier" | "workflow">>): Run {
  return {
    generation: 1,
    tier: "feature",
    project_slug: "steading",
    node_id: `01M2Z6NODE00000000000000${String(o.node_number).padStart(2, "0")}`,
    vcs_url: "https://github.com/steading-ai/steading",
    workflow: feature,
    ...o,
  };
}
