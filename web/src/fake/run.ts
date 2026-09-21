import type { Run, StepRun, Workflow, ModelTotals } from "./types";

// The run started 71 minutes before the page loaded; everything is offset
// from that so the live step is genuinely "now".
export const NOW = Date.now();
const T0 = NOW - 71 * 60_000;
const at = (min: number) => new Date(T0 + min * 60_000).toISOString();

export const feature: Workflow = {
  name: "feature",
  version: "fb2764fd70fd",
  steps: [
    { name: "toolchain", kind: "preparatory", evidence: "exit", retries: 0 },
    { name: "gather-context", kind: "skill", session: "implement", skill: "quick-fix/gather-context", evidence: "artifact", retries: 2, harness: { model: "sonnet", effort: "medium" } },
    { name: "think", kind: "skill", session: "implement", skill: "think", evidence: "artifact", retries: 2, harness: { model: "sonnet", effort: "high" } },
    { name: "plan", kind: "skill", session: "implement", skill: "plan", evidence: "artifact", retries: 2, harness: { model: "sonnet", effort: "high" } },
    { name: "review-plan", kind: "skill", session: "review", skill: "review-plan", evidence: "verdict", on_failure: "revise plan", retries: 2, harness: { model: "opus", effort: "high" } },
    { name: "plan-approval", kind: "gate", evidence: "gate", retries: 1 },
    { name: "implement", kind: "skill", session: "implement", skill: "quick-fix/implement", evidence: "artifact", retries: 2, harness: { model: "sonnet", effort: "high" } },
    { name: "simplify", kind: "skill", session: "implement", skill: "simplify", evidence: "artifact", retries: 2, harness: { model: "sonnet", effort: "medium" } },
    { name: "commit", kind: "skill", session: "implement", skill: "quick-fix/commit", evidence: "commit", retries: 2, harness: { model: "sonnet", effort: "medium" } },
    { name: "clean-tree", kind: "check", evidence: "exit", on_failure: "revise implement", retries: 3 },
    { name: "pr", kind: "skill", session: "implement", skill: "quick-fix/pr", evidence: "url", retries: 2, harness: { model: "sonnet", effort: "medium" } },
    { name: "review", kind: "skill", session: "review", skill: "review", evidence: "verdict", on_failure: "revise implement", retries: 2, harness: { model: "opus", effort: "high" } },
    { name: "merge", kind: "gate", evidence: "status", retries: 1 },
  ],
};

// Priced by the fake service's rate table (synth.ts); dollars are mill's.
const sonnet = (i: number, o: number, cr = 0): ModelTotals[] => [
  { model: "claude-sonnet-5", input_tokens: i, output_tokens: o, cache_read_tokens: cr, cache_write_tokens: 0, usd: (i * 3 + o * 15 + cr * 0.3) / 1_000_000 },
];
const opus = (i: number, o: number, cr = 0): ModelTotals[] => [
  { model: "claude-opus-5", input_tokens: i, output_tokens: o, cache_read_tokens: cr, cache_write_tokens: 0, usd: (i * 15 + o * 75 + cr * 1.5) / 1_000_000 },
];

const SESSION_IMPL = "5c1a2d3e-implement";
const SESSION_REVIEW = "9f0b7c6d-review";

const s = (
  id: string,
  step_name: string,
  attempt: number,
  kind: StepRun["kind"],
  status: StepRun["status"],
  start: number,
  end: number | undefined,
  extra: Partial<StepRun> = {},
): StepRun => ({
  id,
  run_id: "01M2Z7RUN0PAGE00000000RND1",
  step_name,
  attempt,
  kind,
  status,
  started_at: at(start),
  ended_at: end === undefined ? undefined : at(end),
  totals: [],
  heartbeats: 0,
  ...extra,
});

const PR = "https://github.com/steading-ai/steading/pull/41";

export const run: Run = {
  id: "01M2Z7RUN0PAGE00000000RND1",
  node_id: "01M2Z6NODE0000000000000012",
  node_ref: "steading#12",
  node_title: "Run page: rounds, stepper, and the live step",
  project_slug: "steading",
  node_number: 12,
  generation: 1,
  workflow: feature,
  status: "running",
  worker_ref: "core/mill-1",
  branch: "mill/steading-12",
  tier: "feature",
  vcs_url: "https://github.com/steading-ai/steading",
  created_at: at(0),
  step_runs: [
    s("sr-01", "toolchain", 1, "preparatory", "closed", 0, 2, {
      evidence: { kind: "exit", status: 0, output: "mise: trusted /work/mise.toml\nmise node@24.13.0 ✓ (cached)\nmise pnpm@10.20.0 ✓ (cached)\nmise go@1.25.7 ✓ install 4.1s\nmise buf@1.72.0 ✓ (cached)" },
      exit: { status: 0 },
    }),
    s("sr-02", "gather-context", 1, "skill", "closed", 2, 7, {
      session_id: SESSION_IMPL, session_name: "implement",
      evidence: { kind: "artifact", digest: "sha256:3f3f8a9c1e0d" },
      totals: sonnet(18_400, 2_900), exit: { status: 0 },
    }),
    s("sr-03", "think", 1, "skill", "closed", 7, 12, {
      session_id: SESSION_IMPL, session_name: "implement",
      evidence: { kind: "artifact", digest: "sha256:77b1c2d3e4f5" },
      totals: sonnet(9_800, 4_100, 21_000), exit: { status: 0 },
    }),
    s("sr-04", "plan", 1, "skill", "closed", 12, 19, {
      session_id: SESSION_IMPL, session_name: "implement",
      evidence: { kind: "artifact", digest: "sha256:aa10bb20cc30", path: "docs/plans/2026-09-20-run-page.md" },
      totals: sonnet(6_200, 5_800, 34_000), exit: { status: 0 },
    }),
    s("sr-05", "review-plan", 1, "skill", "closed", 19, 24, {
      session_id: SESSION_REVIEW, session_name: "review",
      evidence: { kind: "verdict", decision: "approve", findings: [{ severity: "note", criterion: "AC-3", summary: "Grid view could reuse the stepper's step glyphs" }] },
      totals: opus(41_000, 1_900), exit: { status: 0 },
    }),
    s("sr-06", "plan-approval", 1, "gate", "closed", 24, 24, {
      auto_approved: true,
      evidence: { kind: "gate", gate: "01M2Z6NODE0000000000000013", auto: true },
    }),
    s("sr-07", "implement", 1, "skill", "superseded", 24, 41, {
      session_id: SESSION_IMPL, session_name: "implement", base_commit: "0e4d1a2",
      evidence: { kind: "artifact", digest: "sha256:d00d1e5f00d5" },
      totals: sonnet(31_000, 19_400, 88_000), exit: { status: 0 },
    }),
    s("sr-08", "simplify", 1, "skill", "superseded", 41, 45, {
      session_id: SESSION_IMPL, session_name: "implement", base_commit: "0e4d1a2",
      evidence: { kind: "artifact", digest: "sha256:5e1f5e1f5e1f" },
      totals: sonnet(4_100, 3_300, 120_000), exit: { status: 0 },
    }),
    s("sr-09", "commit", 1, "skill", "superseded", 45, 47, {
      session_id: SESSION_IMPL, session_name: "implement", base_commit: "0e4d1a2",
      evidence: { kind: "commit", commit: "a1f9c0d" },
      totals: sonnet(1_900, 600, 124_000), exit: { status: 0 },
    }),
    s("sr-10", "clean-tree", 1, "check", "failed", 47, 47.2, {
      base_commit: "a1f9c0d", exit: { status: 1 },
    }),
    s("sr-11", "clean-tree", 2, "check", "superseded", 47.5, 47.7, {
      base_commit: "a1f9c0d", exit: { status: 0 },
      evidence: { kind: "exit", status: 0 },
    }),
    s("sr-12", "pr", 1, "skill", "superseded", 48, 50, {
      session_id: SESSION_IMPL, session_name: "implement", base_commit: "a1f9c0d",
      evidence: { kind: "url", url: PR },
      totals: sonnet(2_200, 900, 126_000), exit: { status: 0 },
    }),
    s("sr-13", "review", 1, "skill", "failed", 50, 58, {
      session_id: SESSION_REVIEW, session_name: "review", base_commit: "a1f9c0d",
      // A revise verdict closes nothing: it is the record of the failure.
      evidence: { kind: "verdict", decision: "revise", findings: [
        { severity: "blocking", criterion: "AC-2", summary: "Rounds derivation opens a round on every retry, not only on feedback" },
        { severity: "blocking", criterion: "S-4", summary: "Stepper colours the superseded attempt, not the live round's" },
        { severity: "note", criterion: "AC-1", summary: "Stepper glyphs for gate and preparatory steps are the same shape" },
      ] },
      totals: opus(62_000, 3_400, 40_000), exit: { status: 0 },
    }),
    // Round 2: review/1's revise reopened implement..review.
    s("sr-14", "implement", 2, "skill", "closed", 58, 66, {
      session_id: SESSION_IMPL, session_name: "implement", feedback_from: "sr-13", base_commit: "a1f9c0d",
      evidence: { kind: "artifact", digest: "sha256:2nd2nd2nd2nd" },
      totals: sonnet(8_900, 7_200, 131_000), exit: { status: 0 },
    }),
    s("sr-15", "simplify", 2, "skill", "closed", 66, 67.5, {
      session_id: SESSION_IMPL, session_name: "implement", base_commit: "a1f9c0d",
      evidence: { kind: "artifact", digest: "sha256:5e1f5e1f2222" },
      totals: sonnet(1_400, 900, 139_000), exit: { status: 0 },
    }),
    s("sr-16", "commit", 2, "skill", "closed", 67.5, 68, {
      session_id: SESSION_IMPL, session_name: "implement", base_commit: "a1f9c0d",
      evidence: { kind: "commit", commit: "b72e114" },
      totals: sonnet(1_100, 400, 140_000), exit: { status: 0 },
    }),
    s("sr-17", "clean-tree", 3, "check", "closed", 68, 68.1, {
      base_commit: "b72e114", exit: { status: 0 }, evidence: { kind: "exit", status: 0 },
    }),
    s("sr-18", "pr", 2, "skill", "closed", 68.2, 69, {
      session_id: SESSION_IMPL, session_name: "implement", base_commit: "b72e114",
      evidence: { kind: "url", url: PR },
      totals: sonnet(900, 300, 141_000), exit: { status: 0 },
    }),
    s("sr-19", "review", 2, "skill", "running", 69, undefined, {
      session_id: SESSION_REVIEW, session_name: "review", base_commit: "b72e114",
      totals: opus(14_000, 1_100, 61_000),
    }),
  ],
};

export const runs: Record<string, Run> = { [run.id]: run };

export function findStepRun(r: Run, id: string): StepRun | undefined {
  return r.step_runs.find((x) => x.id === id);
}
