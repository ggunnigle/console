// Placeholder for mill.v1.Activity (mill/docs/activity.md). One record per
// thing that happened inside an attempt; the step page folds them.
import { run } from "./run";

export type Source = "harness" | "workspace" | "check" | "mill";

export type ActivityBody =
  | { kind: "attempt_started"; step: string; attempt: number; step_kind: string; session_id?: string; skill?: string; model?: string }
  | { kind: "attempt_ended"; status: string; evidence?: string; reason?: string }
  | { kind: "prompt"; text: string }
  | { kind: "text"; block_id: string; text: string; delta: boolean; final: boolean }
  | { kind: "thinking"; block_id: string; text: string; delta: boolean; final: boolean }
  | { kind: "tool_call"; call_id: string; name: string; arguments: Record<string, unknown> }
  | { kind: "tool_result"; call_id: string; content: string; is_error: boolean }
  | { kind: "usage"; model: string; input_tokens: number; output_tokens: number; cache_read_tokens: number }
  | { kind: "heartbeat"; strike: number; strikes: number; waiting_seconds: number; tasks: string[] }
  | { kind: "verb"; name: string; arguments: Record<string, unknown>; result?: string; error?: string }
  | { kind: "check"; command: string[]; exit: number; stdout?: string; stderr?: string }
  | { kind: "harness_stderr"; text: string };

export interface Activity {
  step_run_id: string;
  seq: number;
  at: string;
  source: Source;
  parent_call_id?: string;
  bytes: number;
  truncated: boolean;
  body: ActivityBody;
}

type Spec = { source: Source; parent?: string; body: ActivityBody; dt?: number };

function build(stepRunId: string, startedAt: string, specs: Spec[]): Activity[] {
  let t = Date.parse(startedAt);
  return specs.map((s, i) => {
    t += s.dt ?? 4_000;
    const text = JSON.stringify(s.body);
    return {
      step_run_id: stepRunId,
      seq: i + 1,
      at: new Date(t).toISOString(),
      source: s.source,
      parent_call_id: s.parent,
      bytes: text.length,
      truncated: false,
      body: s.body,
    };
  });
}

const H = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "harness", body, ...extra });
const M = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "mill", body, ...extra });
const W = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "workspace", body, ...extra });
const C = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "check", body, ...extra });

const sr = (id: string) => run.step_runs.find((s) => s.id === id)!;
const toolchainOutput = () => { const e = sr("sr-01").evidence; return e?.kind === "exit" ? e.output ?? "" : ""; };

const recorded: Record<string, Spec[]> = {
  // toolchain: preparatory. Exit and output, whole.
  "sr-01": [
    M({ kind: "attempt_started", step: "toolchain", attempt: 1, step_kind: "preparatory" }),
    C({ kind: "check", command: ["sh", "-c", "mise trust /work && mise install"], exit: 0, stdout: toolchainOutput() }, { dt: 110_000 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "exit" }),
  ],
  // commit/2: a skill step whose session runs a workspace verb.
  "sr-16": [
    M({ kind: "attempt_started", step: "commit", attempt: 2, step_kind: "skill", session_id: "5c1a2d3e-implement", skill: "quick-fix/commit", model: "claude-sonnet-5" }),
    M({ kind: "prompt", text: "Commit the change this run made. Stage only the files you changed; write a conventional commit message that says why.\n\nBase commit: a1f9c0d\nBranch: mill/webui-12\nChanged since base: web/src/domain/rounds.ts, web/src/domain/rounds.test.ts, web/src/components/run/Stepper.tsx" }),
    H({ kind: "tool_call", call_id: "c1", name: "Bash", arguments: { command: "git status --short", description: "Show working tree status" } }),
    H({ kind: "tool_result", call_id: "c1", content: " M web/src/components/run/Stepper.tsx\n M web/src/domain/rounds.ts\n M web/src/domain/rounds.test.ts", is_error: false }, { dt: 1_200 }),
    H({ kind: "text", block_id: "b1", text: "Three files, all part of the fix review/1 asked for. One commit.", delta: false, final: true }),
    W({ kind: "verb", name: "git.commit", arguments: { paths: ["web/src/domain/rounds.ts", "web/src/domain/rounds.test.ts", "web/src/components/run/Stepper.tsx"], message: "fix(domain): open a round only on feedback, not on every retry\n\nreview/1 found that three failed attempts of one step with no verdict between them were being split into three rounds. A round is opened by feedback_from, and nothing else." }, result: "b72e114" }, { dt: 900 }),
    H({ kind: "usage", model: "claude-sonnet-5", input_tokens: 1_100, output_tokens: 400, cache_read_tokens: 140_000 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "commit" }),
  ],
  // clean-tree/1: the check that failed and was retried in place.
  "sr-10": [
    M({ kind: "attempt_started", step: "clean-tree", attempt: 1, step_kind: "check" }),
    C({ kind: "check", command: ["scripts/clean-tree"], exit: 1, stderr: "Workspace is dirty: stage, delete, or ignore uncommitted files\n?? web/src/domain/rounds.test.ts.orig\n?? .DS_Store" }, { dt: 9_000 }),
    M({ kind: "attempt_ended", status: "failed", reason: "exit 1" }),
  ],
  "sr-11": [
    M({ kind: "attempt_started", step: "clean-tree", attempt: 2, step_kind: "check" }),
    C({ kind: "check", command: ["scripts/clean-tree"], exit: 0, stdout: "" }, { dt: 8_000 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "exit" }),
  ],
  "sr-17": [
    M({ kind: "attempt_started", step: "clean-tree", attempt: 3, step_kind: "check" }),
    C({ kind: "check", command: ["scripts/clean-tree"], exit: 0, stdout: "" }, { dt: 6_000 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "exit" }),
  ],
  // review/1: the verdict that opened round 2.
  "sr-13": [
    M({ kind: "attempt_started", step: "review", attempt: 1, step_kind: "skill", session_id: "9f0b7c6d-review", skill: "review", model: "claude-opus-5" }),
    M({ kind: "prompt", text: "Review the change this run made against the node's acceptance criteria and scenarios.\n\nBase commit: 0e4d1a2\nBranch: mill/webui-12\nFiles changed since base: 6\n\nAnswer with a verdict: approve, or revise with the blocking findings." }),
    H({ kind: "thinking", block_id: "t1", text: "I need the diff first, then the node's criteria. AC-2 is about rounds: a retry must not open a round.", delta: false, final: true }),
    H({ kind: "tool_call", call_id: "r1", name: "Bash", arguments: { command: "git diff --stat 0e4d1a2..HEAD" } }),
    H({ kind: "tool_result", call_id: "r1", content: " web/src/components/run/Stepper.tsx      |  41 ++++\n web/src/domain/rounds.ts                |  58 ++++++\n web/src/domain/rounds.test.ts           |  92 +++++++++\n web/src/routes/runs.$id.tsx             |  77 ++++++++\n 6 files changed, 301 insertions(+)", is_error: false }, { dt: 1_500 }),
    H({ kind: "tool_call", call_id: "r2", name: "Read", arguments: { file_path: "/work/web/src/domain/rounds.ts" } }),
    H({ kind: "tool_result", call_id: "r2", content: "export function rounds(run) {\n  ...\n  for (const s of ordered) {\n    if (s.status === 'failed' || s.feedback_from) { out.push(cur); cur = [] }\n  ...", is_error: false }, { dt: 900 }),
    H({ kind: "text", block_id: "b1", text: "The rounds derivation opens a round on `status === 'failed'` as well as on `feedback_from`. The domain model says a retry is not a round. That fails AC-2.", delta: false, final: true }),
    H({ kind: "tool_call", call_id: "r3", name: "Agent", arguments: { description: "Check stepper colouring", subagent_type: "Explore", prompt: "In web/src/components/run/Stepper.tsx, which attempt's status colours each step: the latest overall or the latest in the live round?" } }),
    H({ kind: "tool_call", call_id: "r3a", name: "Grep", arguments: { pattern: "status", path: "web/src/components/run/Stepper.tsx" } }, { parent: "r3" }),
    H({ kind: "tool_result", call_id: "r3a", content: "12: const latest = all.at(-1)\n13: color(latest.status)", is_error: false }, { parent: "r3", dt: 700 }),
    H({ kind: "text", block_id: "sb1", text: "The stepper takes `all.at(-1)` — latest overall, which is the superseded attempt after a revise, not the live round's.", delta: false, final: true }, { parent: "r3" }),
    H({ kind: "tool_result", call_id: "r3", content: "Latest overall. After a revise the stepper colours the superseded attempt.", is_error: false }, { dt: 30_000 }),
    H({ kind: "text", block_id: "b2", text: "Two blocking findings and one note. Verdict: revise.", delta: false, final: true }),
    H({ kind: "usage", model: "claude-opus-5", input_tokens: 62_000, output_tokens: 3_400, cache_read_tokens: 40_000 }),
    M({ kind: "attempt_ended", status: "failed", reason: "verdict: revise (2 blocking)" }),
  ],
};

export function recordedActivity(stepRunId: string): Activity[] {
  const spec = recorded[stepRunId];
  const step = sr(stepRunId);
  if (spec) return build(stepRunId, step.started_at, spec);
  // Any other closed attempt gets a generic frame so nothing renders empty.
  return build(stepRunId, step.started_at, [
    M({ kind: "attempt_started", step: step.step_name, attempt: step.attempt, step_kind: step.kind, session_id: step.session_id, model: step.totals[0]?.model }),
    M({ kind: "prompt", text: `(placeholder) prompt for ${step.step_name} attempt ${step.attempt}` }),
    H({ kind: "text", block_id: "b1", text: `(placeholder) the session's report for ${step.step_name}/${step.attempt}.`, delta: false, final: true }),
    M({ kind: "attempt_ended", status: step.status, evidence: step.evidence?.kind }),
  ]);
}

// The live attempt, review/2, as a script the stream plays. Text arrives as
// deltas; the fold coalesces them by block_id.
const live: Spec[] = [
  M({ kind: "attempt_started", step: "review", attempt: 2, step_kind: "skill", session_id: "9f0b7c6d-review", skill: "review", model: "claude-opus-5" }),
  M({ kind: "prompt", text: "implement ran again, at attempt 2, in answer to your findings on attempt 1 (AC-2, S-4).\n\nBase commit: b72e114\nBranch: mill/webui-12\nFiles changed since your last look: web/src/domain/rounds.ts, web/src/domain/rounds.test.ts, web/src/components/run/Stepper.tsx\n\nAnswer with a verdict." }),
  H({ kind: "thinking", block_id: "t1", text: "Re-check the two blocking findings against the new diff; the note can stay a note.", delta: false, final: true }, { dt: 1_800 }),
  H({ kind: "tool_call", call_id: "l1", name: "Bash", arguments: { command: "git diff a1f9c0d..b72e114 -- web/src/domain/rounds.ts" } }),
  H({ kind: "tool_result", call_id: "l1", content: "@@ -12,7 +12,7 @@ export function rounds(run) {\n-    if (s.status === 'failed' || s.feedback_from) {\n+    if (s.feedback_from) {\n       out.push({ cause, steps: cur });", is_error: false }, { dt: 1_100 }),
  ...deltas("b1", "AC-2 is addressed: the round now opens only on `feedback_from`, and the new test `three retries are one round` covers the paper test's `r-103` shape. ", 900),
  H({ kind: "tool_call", call_id: "l2", name: "Bash", arguments: { command: "cd web && pnpm vitest run src/domain" } }),
  H({ kind: "tool_result", call_id: "l2", content: " ✓ src/domain/rounds.test.ts (7 tests) 41ms\n\n Test Files  1 passed (1)\n      Tests  7 passed (7)", is_error: false }, { dt: 6_000 }),
  H({ kind: "tool_call", call_id: "l3", name: "Read", arguments: { file_path: "/work/web/src/components/run/Stepper.tsx" } }),
  H({ kind: "tool_result", call_id: "l3", content: "const live = rounds(run).at(-1)\nconst latest = live.steps.filter(s => s.step_name === ws.name).at(-1) ?? all.at(-1)", is_error: false }, { dt: 800 }),
  ...deltas("b2", "S-4 is addressed: the stepper reads the live round first and falls back to the last attempt only for steps the round has not reached. ", 800),
  H({ kind: "tool_call", call_id: "l4", name: "Bash", arguments: { command: "cd web && pnpm playwright test e2e/run-page.spec.ts", run_in_background: true } }),
  H({ kind: "heartbeat", strike: 1, strikes: 3, waiting_seconds: 180, tasks: ["pnpm playwright test e2e/run-page.spec.ts"] }, { dt: 180_000 }),
  H({ kind: "tool_result", call_id: "l4", content: "Running 4 tests using 2 workers\n  ✓ run page shows two rounds (3.1s)\n  ✓ stepper colours the live round (1.2s)\n  ✓ superseded attempts are dimmed (0.9s)\n  ✓ step page opens from a card (1.4s)\n4 passed (7.2s)", is_error: false }, { dt: 20_000 }),
  ...deltas("b3", "Both blocking findings are resolved and the suite passes. Verdict: approve.", 700),
  H({ kind: "usage", model: "claude-opus-5", input_tokens: 21_000, output_tokens: 1_900, cache_read_tokens: 61_000 }),
  M({ kind: "attempt_ended", status: "closed", evidence: "verdict" }),
];

function deltas(block: string, text: string, dt: number): Spec[] {
  const words = text.split(" ");
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 3) chunks.push(words.slice(i, i + 3).join(" ") + (i + 3 < words.length ? " " : ""));
  return chunks.map((c, i) =>
    H({ kind: "text", block_id: block, text: c, delta: true, final: i === chunks.length - 1 }, { dt: i === 0 ? dt : 120 }),
  );
}

export const LIVE_STEP_RUN = "sr-19";

// Plays the live script: the first `already` records land at once (what the
// store has on record), the rest arrive on a timer. Stops one short of the
// end so the attempt stays running for as long as the page is open.
export function subscribeLive(onRecord: (a: Activity) => void): () => void {
  const all = build(LIVE_STEP_RUN, sr(LIVE_STEP_RUN).started_at, live);
  const already = 9;
  all.slice(0, already).forEach(onRecord);
  let i = already;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    if (i >= all.length - 2) return; // leave usage + attempt_ended unsent
    onRecord(all[i]);
    const next = all[i + 1];
    const body = next?.body;
    i++;
    const wait = body?.kind === "text" && body.delta ? 90 : body?.kind === "heartbeat" ? 4_000 : 2_600;
    timer = setTimeout(tick, wait);
  };
  timer = setTimeout(tick, 800);
  return () => timer && clearTimeout(timer);
}
