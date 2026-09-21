// Placeholder for mill.v1.Activity, as mill/docs/activity.md specifies it at
// mill@c045a03. One record per thing that happened inside an attempt; the
// step page folds them. Kept in step with the spec so the console renders
// the real Logs stream (mill#14) the day it exists.
import { run } from "./run";
import { runs as everyRun } from "./fleet";

export type Source = "harness" | "workspace" | "check" | "mill";

export type ActivityBody =
  | { kind: "attempt_started"; step: string; attempt: number; step_kind: string; session_id?: string; session_name?: string; skill?: string; skill_digest?: string; harness?: string; options?: Record<string, unknown> }
  | { kind: "attempt_ended"; status: string; evidence?: string; reason?: string }
  | { kind: "gate_filed"; gate_kind: string; node_id: string; node_ref: string; title: string }
  | { kind: "prompt"; text: string }
  | { kind: "text"; block_id: string; text: string; delta: boolean; final: boolean }
  | { kind: "thinking"; block_id: string; text: string; delta: boolean; final: boolean }
  | { kind: "tool_call"; call_id: string; name: string; arguments: Record<string, unknown> }
  | { kind: "tool_result"; call_id: string; content: string; is_error: boolean }
  | { kind: "usage"; model: string; input_tokens: number; output_tokens: number; cache_read_tokens: number }
  | { kind: "heartbeat"; strike: number; strikes: number; waiting_seconds: number; tasks: string[] }
  | { kind: "verb_started"; name: string; arguments: Record<string, unknown> }
  | { kind: "verb_output"; stream: "stdout" | "stderr"; data: string }
  | { kind: "verb"; name: string; result?: string; error?: string }
  | { kind: "check_started"; command: string[]; contract?: { exit: number[]; stdout: string } }
  | { kind: "check_output"; stream: "stdout" | "stderr"; data: string }
  | { kind: "check"; exit: number; reason?: string }
  | { kind: "harness_stderr"; text: string };

export interface Activity {
  step_run_id: string;
  seq: number;
  at: string;
  // Set on a record that spans time: a coalesced text block, a check, a verb.
  ended_at?: string;
  source: Source;
  // The model turn the record belongs to (§Turns); 0 on a check step's
  // records and the mill's own. A tool_result takes its call's turn.
  turn: number;
  parent_call_id?: string;
  bytes: number;
  truncated: boolean;
  body: ActivityBody;
}

type Spec = { source: Source; parent?: string; body: ActivityBody; dt?: number; span?: number };

// Turns as the writer assigns them: one opens at the first text, thinking or
// tool_call after a prompt or after the previous turn's usage, and usage
// closes it. A tool_result takes its call's turn; a subagent's records take
// the turn of the call they nest under; a verb takes the turn of the call
// that reached the socket.
function build(stepRunId: string, startedAt: string, specs: Spec[]): Activity[] {
  let t = Date.parse(startedAt);
  let turn = 0;
  let open = false;
  const callTurn = new Map<string, number>();
  return specs.map((s, i) => {
    t += s.dt ?? 4_000;
    const b = s.body;
    let rec = 0;
    if (s.source === "harness" || s.source === "workspace") {
      if (s.parent) rec = callTurn.get(s.parent) ?? turn;
      else if (b.kind === "tool_result") rec = callTurn.get(b.call_id) ?? turn;
      else if (b.kind === "usage") { rec = turn; open = false; }
      else if (b.kind === "heartbeat") rec = turn;
      else {
        if (!open) { turn += 1; open = true; }
        rec = turn;
      }
      if (b.kind === "tool_call") callTurn.set(b.call_id, rec);
    }
    const text = JSON.stringify(b);
    return {
      step_run_id: stepRunId,
      seq: i + 1,
      at: new Date(t).toISOString(),
      ended_at: s.span ? new Date(t + s.span).toISOString() : undefined,
      source: s.source,
      turn: rec,
      parent_call_id: s.parent,
      bytes: text.length,
      truncated: false,
      body: b,
    };
  });
}

const H = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "harness", body, ...extra });
const M = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "mill", body, ...extra });
const W = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "workspace", body, ...extra });
const C = (body: ActivityBody, extra: Partial<Spec> = {}): Spec => ({ source: "check", body, ...extra });

// A step run by id, from whichever fake run holds it.
const owner = (id: string) => Object.values(everyRun).find((r) => r.step_runs.some((s) => s.id === id)) ?? run;
const sr = (id: string) => owner(id).step_runs.find((s) => s.id === id)!;
const toolchainOutput = () => { const e = sr("sr-01").evidence; return e?.kind === "exit" ? e.output ?? "" : ""; };

const recorded: Record<string, Spec[]> = {
  // toolchain: preparatory. Exit and output, whole.
  "sr-01": [
    M({ kind: "attempt_started", step: "toolchain", attempt: 1, step_kind: "preparatory" }),
    C({ kind: "check_started", command: ["sh", "-c", "mise trust /work && mise install"] }, { dt: 200 }),
    ...toolchainOutput().split("\n").map((line, i) => C({ kind: "check_output", stream: "stdout", data: line + "\n" }, { dt: i === 0 ? 800 : 26_000 })),
    C({ kind: "check", exit: 0 }, { dt: 4_000 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "exit" }),
  ],
  // commit/2: a skill step whose session runs a workspace verb.
  "sr-16": [
    M({ kind: "attempt_started", step: "commit", attempt: 2, step_kind: "skill", session_id: "5c1a2d3e-implement", session_name: "implement", skill: "quick-fix/commit", skill_digest: "sha256:c0mm17", harness: "claude", options: { model: "sonnet", effort: "medium" } }),
    M({ kind: "prompt", text: "Commit the change this run made. Stage only the files you changed; write a conventional commit message that says why.\n\nBase commit: a1f9c0d\nBranch: mill/steading-12\nChanged since base: web/src/domain/rounds.ts, web/src/domain/rounds.test.ts, web/src/components/run/Stepper.tsx" }),
    H({ kind: "tool_call", call_id: "c1", name: "Bash", arguments: { command: "git status --short", description: "Show working tree status" } }),
    H({ kind: "usage", model: "claude-sonnet-5", input_tokens: 300, output_tokens: 90, cache_read_tokens: 139000 }, { dt: 300 }),
    H({ kind: "tool_result", call_id: "c1", content: " M web/src/components/run/Stepper.tsx\n M web/src/domain/rounds.ts\n M web/src/domain/rounds.test.ts", is_error: false }, { dt: 1_200 }),
    H({ kind: "text", block_id: "b1", text: "Three files, all part of the fix review/1 asked for. One commit.", delta: false, final: true }),
    H({ kind: "tool_call", call_id: "c2", name: "Bash", arguments: { command: "git commit -F .git/COMMIT_MSG web/src/domain/rounds.ts web/src/domain/rounds.test.ts web/src/components/run/Stepper.tsx" } }),
    W({ kind: "verb_started", name: "git.commit", arguments: { paths: ["web/src/domain/rounds.ts", "web/src/domain/rounds.test.ts", "web/src/components/run/Stepper.tsx"], message: "fix(domain): open a round only on feedback, not on every retry\n\nreview/1 found that three failed attempts of one step with no verdict between them were being split into three rounds. A round is opened by feedback_from, and nothing else." } }, { dt: 900 }),
    W({ kind: "verb_output", stream: "stdout", data: "[mill/steading-12 b72e114] fix(domain): open a round only on feedback, not on every retry\n 3 files changed, 41 insertions(+), 9 deletions(-)\n" }, { dt: 400 }),
    W({ kind: "verb", name: "git.commit", result: "b72e114" }, { dt: 100 }),
    H({ kind: "usage", model: "claude-sonnet-5", input_tokens: 400, output_tokens: 210, cache_read_tokens: 140000 }, { dt: 300 }),
    H({ kind: "tool_result", call_id: "c2", content: "[mill/steading-12 b72e114] fix(domain): open a round only on feedback, not on every retry\n 3 files changed, 41 insertions(+), 9 deletions(-)", is_error: false }, { dt: 200 }),
    H({ kind: "text", block_id: "b2", text: "Committed b72e114.", delta: false, final: true }),
    H({ kind: "usage", model: "claude-sonnet-5", input_tokens: 400, output_tokens: 100, cache_read_tokens: 140000 }, { dt: 300 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "commit" }),
  ],
  // clean-tree/1: the check that failed and was retried in place.
  "sr-10": [
    M({ kind: "attempt_started", step: "clean-tree", attempt: 1, step_kind: "check" }),
    C({ kind: "check_started", command: ["scripts/clean-tree"], contract: { exit: [0], stdout: "none" } }, { dt: 200 }),
    C({ kind: "check_output", stream: "stderr", data: "Workspace is dirty: stage, delete, or ignore uncommitted files\n?? web/src/domain/rounds.test.ts.orig\n?? .DS_Store\n" }, { dt: 8_000 }),
    C({ kind: "check", exit: 1, reason: "exit status 1" }, { dt: 300 }),
    M({ kind: "attempt_ended", status: "failed", reason: "exit status 1" }),
  ],
  "sr-11": [
    M({ kind: "attempt_started", step: "clean-tree", attempt: 2, step_kind: "check" }),
    C({ kind: "check_started", command: ["scripts/clean-tree"], contract: { exit: [0], stdout: "none" } }, { dt: 200 }),
    C({ kind: "check", exit: 0 }, { dt: 7_000 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "exit" }),
  ],
  "sr-17": [
    M({ kind: "attempt_started", step: "clean-tree", attempt: 3, step_kind: "check" }),
    C({ kind: "check_started", command: ["scripts/clean-tree"], contract: { exit: [0], stdout: "none" } }, { dt: 200 }),
    C({ kind: "check", exit: 0 }, { dt: 5_000 }),
    M({ kind: "attempt_ended", status: "closed", evidence: "exit" }),
  ],
  // review/1: the verdict that opened round 2.
  "sr-13": [
    M({ kind: "attempt_started", step: "review", attempt: 1, step_kind: "skill", session_id: "9f0b7c6d-review", session_name: "review", skill: "review", skill_digest: "sha256:r3v13w", harness: "claude", options: { model: "opus", effort: "high", tools: { deny: ["Write", "Edit", "NotebookEdit"] } } }),
    M({ kind: "prompt", text: "Review the change this run made against the node's acceptance criteria and scenarios.\n\nBase commit: 0e4d1a2\nBranch: mill/steading-12\nFiles changed since base: 6\n\nAnswer with a verdict: approve, or revise with the blocking findings." }),
    H({ kind: "thinking", block_id: "t1", text: "I need the diff first, then the node's criteria. AC-2 is about rounds: a retry must not open a round.", delta: false, final: true }),
    H({ kind: "tool_call", call_id: "r1", name: "Bash", arguments: { command: "git diff --stat 0e4d1a2..HEAD" } }),
    H({ kind: "usage", model: "claude-opus-5", input_tokens: 20000, output_tokens: 300, cache_read_tokens: 40000 }, { dt: 300 }),
    H({ kind: "tool_result", call_id: "r1", content: " web/src/components/run/Stepper.tsx      |  41 ++++\n web/src/domain/rounds.ts                |  58 ++++++\n web/src/domain/rounds.test.ts           |  92 +++++++++\n web/src/routes/runs.$id.tsx             |  77 ++++++++\n 6 files changed, 301 insertions(+)", is_error: false }, { dt: 1_500 }),
    H({ kind: "tool_call", call_id: "r2", name: "Read", arguments: { file_path: "/work/web/src/domain/rounds.ts" } }),
    H({ kind: "usage", model: "claude-opus-5", input_tokens: 600, output_tokens: 80, cache_read_tokens: 60000 }, { dt: 300 }),
    H({ kind: "tool_result", call_id: "r2", content: "export function rounds(run) {\n  ...\n  for (const s of ordered) {\n    if (s.status === 'failed' || s.feedback_from) { out.push(cur); cur = [] }\n  ...", is_error: false }, { dt: 900 }),
    H({ kind: "text", block_id: "b1", text: "The rounds derivation opens a round on `status === 'failed'` as well as on `feedback_from`. The domain model says a retry is not a round. That fails AC-2.", delta: false, final: true }),
    H({ kind: "tool_call", call_id: "r3", name: "Agent", arguments: { description: "Check stepper colouring", subagent_type: "Explore", prompt: "In web/src/components/run/Stepper.tsx, which attempt's status colours each step: the latest overall or the latest in the live round?" } }),
    H({ kind: "usage", model: "claude-opus-5", input_tokens: 1200, output_tokens: 400, cache_read_tokens: 60000 }, { dt: 300 }),
    H({ kind: "tool_call", call_id: "r3a", name: "Grep", arguments: { pattern: "status", path: "web/src/components/run/Stepper.tsx" } }, { parent: "r3" }),
    H({ kind: "tool_result", call_id: "r3a", content: "12: const latest = all.at(-1)\n13: color(latest.status)", is_error: false }, { parent: "r3", dt: 700 }),
    H({ kind: "text", block_id: "sb1", text: "The stepper takes `all.at(-1)` — latest overall, which is the superseded attempt after a revise, not the live round's.", delta: false, final: true }, { parent: "r3" }),
    H({ kind: "tool_result", call_id: "r3", content: "Latest overall. After a revise the stepper colours the superseded attempt.", is_error: false }, { dt: 30_000 }),
    H({ kind: "text", block_id: "b2", text: "Two blocking findings and one note. Verdict: revise.", delta: false, final: true }),
    H({ kind: "usage", model: "claude-opus-5", input_tokens: 40200, output_tokens: 2600, cache_read_tokens: 40000 }, { dt: 300 }),
    M({ kind: "attempt_ended", status: "failed", reason: "verdict: revise, 2 blocking" }),
  ],
};

export function recordedActivity(stepRunId: string): Activity[] {
  const spec = recorded[stepRunId];
  const step = sr(stepRunId);
  const ws = owner(stepRunId).workflow.steps.find((w) => w.name === step.step_name);
  if (spec) return build(stepRunId, step.started_at, spec);
  // Any other closed attempt gets a generic frame so nothing renders empty.
  return build(stepRunId, step.started_at, [
    M({ kind: "attempt_started", step: step.step_name, attempt: step.attempt, step_kind: step.kind, session_id: step.session_id, session_name: step.session_name, skill: ws?.skill, harness: ws?.skill ? "claude" : undefined, options: ws?.harness }),
    ...(step.kind === "gate" ? [M({ kind: "gate_filed", gate_kind: "plan-approval", node_id: "01M2Z6NODE0000000000000013", node_ref: "steading#13", title: "Approve the plan for steading#12?" })] : []),
    M({ kind: "prompt", text: `(placeholder) prompt for ${step.step_name} attempt ${step.attempt}` }),
    H({ kind: "text", block_id: "b1", text: `(placeholder) the session's report for ${step.step_name}/${step.attempt}.`, delta: false, final: true }),
    M({ kind: "attempt_ended", status: step.status, evidence: step.evidence?.kind }),
  ]);
}

// The live attempt, review/2, as a script the stream plays. Text arrives as
// deltas; the fold coalesces them by block_id.
const live: Spec[] = [
  M({ kind: "attempt_started", step: "review", attempt: 2, step_kind: "skill", session_id: "9f0b7c6d-review", session_name: "review", skill: "review", skill_digest: "sha256:r3v13w", harness: "claude", options: { model: "opus", effort: "high", tools: { deny: ["Write", "Edit", "NotebookEdit"] } } }),
  M({ kind: "prompt", text: "implement ran again, at attempt 2, in answer to your findings on attempt 1 (AC-2, S-4).\n\nBase commit: b72e114\nBranch: mill/steading-12\nFiles changed since your last look: web/src/domain/rounds.ts, web/src/domain/rounds.test.ts, web/src/components/run/Stepper.tsx\n\nAnswer with a verdict." }),
  H({ kind: "thinking", block_id: "t1", text: "Re-check the two blocking findings against the new diff; the note can stay a note.", delta: false, final: true }, { dt: 1_800 }),
  H({ kind: "tool_call", call_id: "l1", name: "Bash", arguments: { command: "git diff a1f9c0d..b72e114 -- web/src/domain/rounds.ts" } }),
  H({ kind: "usage", model: "claude-opus-5", input_tokens: 9000, output_tokens: 200, cache_read_tokens: 61000 }, { dt: 300 }),
  H({ kind: "tool_result", call_id: "l1", content: "@@ -12,7 +12,7 @@ export function rounds(run) {\n-    if (s.status === 'failed' || s.feedback_from) {\n+    if (s.feedback_from) {\n       out.push({ cause, steps: cur });", is_error: false }, { dt: 1_100 }),
  ...deltas("b1", "AC-2 is addressed: the round now opens only on `feedback_from`, and the new test `three retries are one round` covers the paper test's `r-103` shape. ", 900),
  H({ kind: "tool_call", call_id: "l2", name: "Bash", arguments: { command: "cd web && pnpm vitest run src/domain" } }),
  H({ kind: "usage", model: "claude-opus-5", input_tokens: 700, output_tokens: 260, cache_read_tokens: 70000 }, { dt: 300 }),
  H({ kind: "tool_result", call_id: "l2", content: " ✓ src/domain/rounds.test.ts (7 tests) 41ms\n\n Test Files  1 passed (1)\n      Tests  7 passed (7)", is_error: false }, { dt: 6_000 }),
  H({ kind: "tool_call", call_id: "l3", name: "Read", arguments: { file_path: "/work/web/src/components/run/Stepper.tsx" } }),
  H({ kind: "usage", model: "claude-opus-5", input_tokens: 300, output_tokens: 60, cache_read_tokens: 71000 }, { dt: 300 }),
  H({ kind: "tool_result", call_id: "l3", content: "const live = rounds(run).at(-1)\nconst latest = live.steps.filter(s => s.step_name === ws.name).at(-1) ?? all.at(-1)", is_error: false }, { dt: 800 }),
  ...deltas("b2", "S-4 is addressed: the stepper reads the live round first and falls back to the last attempt only for steps the round has not reached. ", 800),
  H({ kind: "tool_call", call_id: "l4", name: "Bash", arguments: { command: "cd web && pnpm playwright test e2e/run-page.spec.ts", run_in_background: true } }),
  H({ kind: "usage", model: "claude-opus-5", input_tokens: 500, output_tokens: 240, cache_read_tokens: 71000 }, { dt: 300 }),
  H({ kind: "heartbeat", strike: 1, strikes: 3, waiting_seconds: 180, tasks: ["pnpm playwright test e2e/run-page.spec.ts"] }, { dt: 180_000 }),
  H({ kind: "tool_result", call_id: "l4", content: "Running 4 tests using 2 workers\n  ✓ run page shows two rounds (3.1s)\n  ✓ stepper colours the live round (1.2s)\n  ✓ superseded attempts are dimmed (0.9s)\n  ✓ step page opens from a card (1.4s)\n4 passed (7.2s)", is_error: false }, { dt: 20_000 }),
  ...deltas("b3", "Both blocking findings are resolved and the suite passes. Verdict: approve.", 700),
  H({ kind: "usage", model: "claude-opus-5", input_tokens: 10500, output_tokens: 1100, cache_read_tokens: 71000 }, { dt: 300 }),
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
  const already = 10;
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
