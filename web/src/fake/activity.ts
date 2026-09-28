// mill.v1.Activity, as mill/docs/activity.md specifies it at mill@c045a03.
// One record per thing that happened inside an attempt; the step page folds
// them. Every record here is a real generated message (ADR-003); only the
// script that assembles them (turn bookkeeping, timing) is the fake's own.
import { create } from "@bufbuild/protobuf";
import type { JsonObject } from "@bufbuild/protobuf";
import {
  ActivitySchema,
  ActivitySource,
  AttemptEndedSchema,
  AttemptStartedSchema,
  CheckResultSchema,
  CheckSchema,
  CheckStartedSchema,
  EvidenceKind,
  Feedback,
  GateFiledSchema,
  HarnessStderrSchema,
  OutputSchema,
  PromptSchema,
  StdoutShape,
  StepKind,
  StepRunStatus,
  TextSchema,
  ThinkingSchema,
  ToolCallSchema,
  ToolResultSchema,
  VerbSchema,
  VerbStartedSchema,
  type Activity,
  type Check,
} from "@/gen/mill/v1/mill_pb";
import { HeartbeatSchema, TokenCountsSchema, UsageSchema } from "@/gen/harness/v1/harness_pb";
import { fromMs } from "@/domain/time";
import { harnessChoice } from "@/domain/step";
import { exit } from "./build";
import { run } from "./scripted-run";
import { runs as everyRun } from "./sample-runs";

export type { Activity };

type Body = Activity["body"];

const enc = new TextEncoder();

// --- one constructor per Activity.body case, each a real message ------------

const prompt = (text: string): Body => ({ case: "prompt", value: create(PromptSchema, { text }) });

const text = (blockId: string, text: string, delta: boolean, final: boolean): Body =>
  ({ case: "text", value: create(TextSchema, { blockId, text, delta, final }) });

const thinking = (blockId: string, text: string, delta: boolean, final: boolean): Body =>
  ({ case: "thinking", value: create(ThinkingSchema, { blockId, text, delta, final }) });

const toolCall = (callId: string, name: string, args: JsonObject): Body =>
  ({ case: "toolCall", value: create(ToolCallSchema, { callId, name, arguments: args }) });

const toolResult = (callId: string, content: string, isError = false): Body =>
  ({ case: "toolResult", value: create(ToolResultSchema, { callId, content, isError }) });

const usage = (model: string, input: number, output: number, cacheRead = 0): Body =>
  ({
    case: "usage",
    value: create(UsageSchema, {
      byModel: { [model]: create(TokenCountsSchema, { input: BigInt(input), output: BigInt(output), cacheRead: BigInt(cacheRead), cacheWrite: 0n }) },
    }),
  });

const heartbeat = (strike: number, strikes: number, waitingSeconds: number, tasks: string[]): Body =>
  ({ case: "heartbeat", value: create(HeartbeatSchema, { strike, strikes, waitingSeconds: BigInt(waitingSeconds), tasks }) });

const verbStarted = (name: string, args: Record<string, string>): Body =>
  ({ case: "verbStarted", value: create(VerbStartedSchema, { name, arguments: args }) });

const verbOutput = (stream: string, data: string): Body =>
  ({ case: "verbOutput", value: create(OutputSchema, { stream, data: enc.encode(data) }) });

const verb = (name: string, result?: string, error?: string): Body =>
  ({ case: "verb", value: create(VerbSchema, { name, result: result ?? "", error: error ?? "" }) });

const contract = (exitCodes: number[]): Check => create(CheckSchema, { command: [], exit: exitCodes, stdout: StdoutShape.NONE, stdoutSchema: "", feedback: Feedback.UNSPECIFIED });

const checkStarted = (command: string[], exitCodes?: number[]): Body =>
  ({ case: "checkStarted", value: create(CheckStartedSchema, { command, contract: exitCodes ? contract(exitCodes) : undefined }) });

const checkOutput = (stream: string, data: string): Body =>
  ({ case: "checkOutput", value: create(OutputSchema, { stream, data: enc.encode(data) }) });

const check = (exitCode: number, reason?: string): Body =>
  ({ case: "check", value: create(CheckResultSchema, { exit: exit(exitCode), reason: reason ?? "" }) });

const harnessStderr = (msg: string): Body => ({ case: "harnessStderr", value: create(HarnessStderrSchema, { text: msg }) });

const gateFiled = (kind: string, nodeId: string, nodeRef: string, title: string): Body =>
  ({ case: "gateFiled", value: create(GateFiledSchema, { kind, nodeId, nodeRef, title }) });

interface AttemptStartedInput {
  step: string;
  attempt: number;
  kind: StepKind;
  sessionId?: string;
  sessionName?: string;
  skillName?: string;
  skillDigest?: string;
  harness?: string;
  options?: JsonObject;
}

const attemptStarted = (o: AttemptStartedInput): Body =>
  ({
    case: "attemptStarted",
    value: create(AttemptStartedSchema, {
      step: o.step,
      attempt: BigInt(o.attempt),
      kind: o.kind,
      sessionId: o.sessionId ?? "",
      sessionName: o.sessionName ?? "",
      skillName: o.skillName ?? "",
      skillDigest: o.skillDigest ?? "",
      harness: o.harness ?? "",
      options: o.options,
    }),
  });

const attemptEnded = (status: StepRunStatus, evidenceKind?: EvidenceKind, reason?: string): Body =>
  ({ case: "attemptEnded", value: create(AttemptEndedSchema, { status, evidenceKind: evidenceKind ?? EvidenceKind.UNSPECIFIED, reason: reason ?? "" }) });

// --- the script -----------------------------------------------------------

type Spec = { source: ActivitySource; parent?: string; body: Body; dt?: number; span?: number };

const H = (body: Body, extra: Partial<Spec> = {}): Spec => ({ source: ActivitySource.HARNESS, body, ...extra });
const M = (body: Body, extra: Partial<Spec> = {}): Spec => ({ source: ActivitySource.MILL, body, ...extra });
const W = (body: Body, extra: Partial<Spec> = {}): Spec => ({ source: ActivitySource.WORKSPACE, body, ...extra });
const C = (body: Body, extra: Partial<Spec> = {}): Spec => ({ source: ActivitySource.CHECK, body, ...extra });

const bytesOf = (b: Body): bigint =>
  BigInt(JSON.stringify(b, (_k, v) => (typeof v === "bigint" ? v.toString() : v instanceof Uint8Array ? Array.from(v) : v)).length);

// Turns as the writer assigns them: one opens at the first text, thinking or
// tool_call after a prompt or after the previous turn's usage, and usage
// closes it. A tool_result takes its call's turn; a subagent's records take
// the turn of the call they nest under; a verb takes the turn of the call
// that reached the socket.
function build(stepRunId: string, startedAtMs: number, specs: Spec[]): Activity[] {
  let t = startedAtMs;
  let turn = 0;
  let open = false;
  const callTurn = new Map<string, number>();
  return specs.map((s, i) => {
    t += s.dt ?? 4_000;
    const b = s.body;
    let rec = 0;
    if (s.source === ActivitySource.HARNESS || s.source === ActivitySource.WORKSPACE) {
      if (s.parent) rec = callTurn.get(s.parent) ?? turn;
      else if (b.case === "toolResult") rec = callTurn.get(b.value.callId) ?? turn;
      else if (b.case === "usage") { rec = turn; open = false; }
      else if (b.case === "heartbeat") rec = turn;
      else {
        if (!open) { turn += 1; open = true; }
        rec = turn;
      }
      if (b.case === "toolCall") callTurn.set(b.value.callId, rec);
    }
    return create(ActivitySchema, {
      stepRunId,
      seq: BigInt(i + 1),
      at: fromMs(t),
      endedAt: s.span ? fromMs(t + s.span) : undefined,
      source: s.source,
      turn: BigInt(rec),
      parentCallId: s.parent ?? "",
      bytes: bytesOf(b),
      truncated: false,
      body: b,
    });
  });
}

// A step run by id, from whichever fake run holds it.
const owner = (id: string) => Object.values(everyRun).find((r) => r.stepRuns.some((s) => s.stepRun?.id === id)) ?? run;
const sr = (id: string) => owner(id).stepRuns.find((s) => s.stepRun?.id === id)!;
const toolchainOutput = () => { const e = sr("sr-01").evidence; return e?.value.case === "exit" ? e.output : ""; };

const recorded: Record<string, Spec[]> = {
  // toolchain: preparatory. Exit and output, whole.
  "sr-01": [
    M(attemptStarted({ step: "toolchain", attempt: 1, kind: StepKind.PREPARATORY })),
    C(checkStarted(["sh", "-c", "mise trust /work && mise install"]), { dt: 200 }),
    ...toolchainOutput().split("\n").map((line, i) => C(checkOutput("stdout", line + "\n"), { dt: i === 0 ? 800 : 26_000 })),
    C(check(0), { dt: 4_000 }),
    M(attemptEnded(StepRunStatus.CLOSED, EvidenceKind.EXIT)),
  ],
  // commit/2: a skill step whose session runs a workspace verb.
  "sr-16": [
    M(attemptStarted({ step: "commit", attempt: 2, kind: StepKind.SKILL, sessionId: "5c1a2d3e-implement", sessionName: "implement", skillName: "quick-fix/commit", skillDigest: "sha256:c0mm17", harness: "claude", options: { model: "sonnet", effort: "medium" } })),
    M(prompt("Commit the change this run made. Stage only the files you changed; write a conventional commit message that says why.\n\nBase commit: a1f9c0d\nBranch: mill/steading-12\nChanged since base: web/src/domain/rounds.ts, web/src/domain/rounds.test.ts, web/src/components/run/Stepper.tsx")),
    H(toolCall("c1", "Bash", { command: "git status --short", description: "Show working tree status" })),
    H(usage("claude-sonnet-5", 300, 90, 139000), { dt: 300 }),
    H(toolResult("c1", " M web/src/components/run/Stepper.tsx\n M web/src/domain/rounds.ts\n M web/src/domain/rounds.test.ts"), { dt: 1_200 }),
    H(text("b1", "Three files, all part of the fix review/1 asked for. One commit.", false, true)),
    H(toolCall("c2", "Bash", { command: "git commit -F .git/COMMIT_MSG web/src/domain/rounds.ts web/src/domain/rounds.test.ts web/src/components/run/Stepper.tsx" })),
    W(verbStarted("git.commit", { paths: "web/src/domain/rounds.ts, web/src/domain/rounds.test.ts, web/src/components/run/Stepper.tsx", message: "fix(domain): open a round only on feedback, not on every retry\n\nreview/1 found that three failed attempts of one step with no verdict between them were being split into three rounds. A round is opened by feedback_from, and nothing else." }), { dt: 900 }),
    W(verbOutput("stdout", "[mill/steading-12 b72e114] fix(domain): open a round only on feedback, not on every retry\n 3 files changed, 41 insertions(+), 9 deletions(-)\n"), { dt: 400 }),
    W(verb("git.commit", "b72e114"), { dt: 100 }),
    H(usage("claude-sonnet-5", 400, 210, 140000), { dt: 300 }),
    H(toolResult("c2", "[mill/steading-12 b72e114] fix(domain): open a round only on feedback, not on every retry\n 3 files changed, 41 insertions(+), 9 deletions(-)"), { dt: 200 }),
    H(text("b2", "Committed b72e114.", false, true)),
    H(usage("claude-sonnet-5", 400, 100, 140000), { dt: 300 }),
    M(attemptEnded(StepRunStatus.CLOSED, EvidenceKind.COMMIT)),
  ],
  // clean-tree/1: the check that failed and was retried in place.
  "sr-10": [
    M(attemptStarted({ step: "clean-tree", attempt: 1, kind: StepKind.CHECK })),
    C(checkStarted(["scripts/clean-tree"], [0]), { dt: 200 }),
    C(checkOutput("stderr", "Workspace is dirty: stage, delete, or ignore uncommitted files\n?? web/src/domain/rounds.test.ts.orig\n?? .DS_Store\n"), { dt: 8_000 }),
    C(check(1, "exit status 1"), { dt: 300 }),
    M(attemptEnded(StepRunStatus.FAILED, undefined, "exit status 1")),
  ],
  "sr-11": [
    M(attemptStarted({ step: "clean-tree", attempt: 2, kind: StepKind.CHECK })),
    C(checkStarted(["scripts/clean-tree"], [0]), { dt: 200 }),
    C(check(0), { dt: 7_000 }),
    M(attemptEnded(StepRunStatus.CLOSED, EvidenceKind.EXIT)),
  ],
  "sr-17": [
    M(attemptStarted({ step: "clean-tree", attempt: 3, kind: StepKind.CHECK })),
    C(checkStarted(["scripts/clean-tree"], [0]), { dt: 200 }),
    C(check(0), { dt: 5_000 }),
    M(attemptEnded(StepRunStatus.CLOSED, EvidenceKind.EXIT)),
  ],
  // review/1: the verdict that opened round 2.
  "sr-13": [
    M(attemptStarted({ step: "review", attempt: 1, kind: StepKind.SKILL, sessionId: "9f0b7c6d-review", sessionName: "review", skillName: "review", skillDigest: "sha256:r3v13w", harness: "claude", options: { model: "opus", effort: "high", tools: { deny: ["Write", "Edit", "NotebookEdit"] } } })),
    M(prompt("Review the change this run made against the node's acceptance criteria and scenarios.\n\nBase commit: 0e4d1a2\nBranch: mill/steading-12\nFiles changed since base: 6\n\nAnswer with a verdict: approve, or revise with the blocking findings.")),
    H(thinking("t1", "I need the diff first, then the node's criteria. AC-2 is about rounds: a retry must not open a round.", false, true)),
    H(toolCall("r1", "Bash", { command: "git diff --stat 0e4d1a2..HEAD" })),
    H(usage("claude-opus-5", 20000, 300, 40000), { dt: 300 }),
    H(toolResult("r1", " web/src/components/run/Stepper.tsx      |  41 ++++\n web/src/domain/rounds.ts                |  58 ++++++\n web/src/domain/rounds.test.ts           |  92 +++++++++\n web/src/routes/runs.$id.tsx             |  77 ++++++++\n 6 files changed, 301 insertions(+)"), { dt: 1_500 }),
    H(toolCall("r2", "Read", { file_path: "/work/web/src/domain/rounds.ts" })),
    H(usage("claude-opus-5", 600, 80, 60000), { dt: 300 }),
    H(toolResult("r2", "export function rounds(run) {\n  ...\n  for (const s of ordered) {\n    if (s.status === 'failed' || s.feedback_from) { out.push(cur); cur = [] }\n  ..."), { dt: 900 }),
    H(text("b1", "The rounds derivation opens a round on `status === 'failed'` as well as on `feedback_from`. The domain model says a retry is not a round. That fails AC-2.", false, true)),
    H(toolCall("r3", "Agent", { description: "Check stepper colouring", subagent_type: "Explore", prompt: "In web/src/components/run/Stepper.tsx, which attempt's status colours each step: the latest overall or the latest in the live round?" })),
    H(usage("claude-opus-5", 1200, 400, 60000), { dt: 300 }),
    H(toolCall("r3a", "Grep", { pattern: "status", path: "web/src/components/run/Stepper.tsx" }), { parent: "r3" }),
    H(toolResult("r3a", "12: const latest = all.at(-1)\n13: color(latest.status)"), { parent: "r3", dt: 700 }),
    H(text("sb1", "The stepper takes `all.at(-1)` — latest overall, which is the superseded attempt after a revise, not the live round's.", false, true), { parent: "r3" }),
    H(toolResult("r3", "Latest overall. After a revise the stepper colours the superseded attempt."), { dt: 30_000 }),
    H(text("b2", "Two blocking findings and one note. Verdict: revise.", false, true)),
    H(usage("claude-opus-5", 40200, 2600, 40000), { dt: 300 }),
    M(attemptEnded(StepRunStatus.FAILED, undefined, "verdict: revise, 2 blocking")),
  ],
};

export function recordedActivity(stepRunId: string): Activity[] {
  const spec = recorded[stepRunId];
  const detail = sr(stepRunId);
  const stepRun = detail.stepRun!;
  const ws = owner(stepRunId).workflow.steps.find((w) => w.name === stepRun.stepName);
  const startedAtMs = stepRun.startedAt ? Number(stepRun.startedAt.seconds) * 1000 : Date.now();
  if (spec) return build(stepRunId, startedAtMs, spec);
  // Any other closed attempt gets a generic frame so nothing renders empty.
  const hc = ws ? harnessChoice(ws) : {};
  const options: JsonObject | undefined = hc.model || hc.effort ? { ...(hc.model ? { model: hc.model } : {}), ...(hc.effort ? { effort: hc.effort } : {}) } : undefined;
  return build(stepRunId, startedAtMs, [
    M(attemptStarted({ step: stepRun.stepName, attempt: Number(stepRun.attempt), kind: stepRun.kind, sessionId: stepRun.sessionId, sessionName: detail.session?.name, skillName: ws?.skill?.name, skillDigest: ws?.skill?.digest, harness: ws?.skill ? "claude" : undefined, options })),
    ...(stepRun.kind === StepKind.GATE ? [M(gateFiled("plan-approval", "01M2Z6NODE0000000000000013", "steading#13", "Approve the plan for steading#12?"))] : []),
    M(prompt(`(placeholder) prompt for ${stepRun.stepName} attempt ${stepRun.attempt}`)),
    H(text("b1", `(placeholder) the session's report for ${stepRun.stepName}/${stepRun.attempt}.`, false, true)),
    M(attemptEnded(stepRun.status, detail.evidence?.kind)),
  ]);
}

// The live attempt, review/2, as a script the stream plays. Text arrives as
// deltas; the fold coalesces them by block_id.
const live: Spec[] = [
  M(attemptStarted({ step: "review", attempt: 2, kind: StepKind.SKILL, sessionId: "9f0b7c6d-review", sessionName: "review", skillName: "review", skillDigest: "sha256:r3v13w", harness: "claude", options: { model: "opus", effort: "high", tools: { deny: ["Write", "Edit", "NotebookEdit"] } } })),
  M(prompt("implement ran again, at attempt 2, in answer to your findings on attempt 1 (AC-2, S-4).\n\nBase commit: b72e114\nBranch: mill/steading-12\nFiles changed since your last look: web/src/domain/rounds.ts, web/src/domain/rounds.test.ts, web/src/components/run/Stepper.tsx\n\nAnswer with a verdict.")),
  H(thinking("t1", "Re-check the two blocking findings against the new diff; the note can stay a note.", false, true), { dt: 1_800 }),
  H(toolCall("l1", "Bash", { command: "git diff a1f9c0d..b72e114 -- web/src/domain/rounds.ts" })),
  H(usage("claude-opus-5", 9000, 200, 61000), { dt: 300 }),
  H(toolResult("l1", "@@ -12,7 +12,7 @@ export function rounds(run) {\n-    if (s.status === 'failed' || s.feedback_from) {\n+    if (s.feedback_from) {\n       out.push({ cause, steps: cur });"), { dt: 1_100 }),
  ...deltas("b1", "AC-2 is addressed: the round now opens only on `feedback_from`, and the new test `three retries are one round` covers the paper test's `r-103` shape. ", 900),
  H(toolCall("l2", "Bash", { command: "cd web && pnpm vitest run src/domain" })),
  H(usage("claude-opus-5", 700, 260, 70000), { dt: 300 }),
  H(toolResult("l2", " ✓ src/domain/rounds.test.ts (7 tests) 41ms\n\n Test Files  1 passed (1)\n      Tests  7 passed (7)"), { dt: 6_000 }),
  H(toolCall("l3", "Read", { file_path: "/work/web/src/components/run/Stepper.tsx" })),
  H(usage("claude-opus-5", 300, 60, 71000), { dt: 300 }),
  H(toolResult("l3", "const live = rounds(run).at(-1)\nconst latest = live.steps.filter(s => s.step_name === ws.name).at(-1) ?? all.at(-1)"), { dt: 800 }),
  ...deltas("b2", "S-4 is addressed: the stepper reads the live round first and falls back to the last attempt only for steps the round has not reached. ", 800),
  H(toolCall("l4", "Bash", { command: "cd web && pnpm playwright test e2e/run-page.spec.ts", run_in_background: true })),
  H(usage("claude-opus-5", 500, 240, 71000), { dt: 300 }),
  H(heartbeat(1, 3, 180, ["pnpm playwright test e2e/run-page.spec.ts"]), { dt: 180_000 }),
  H(toolResult("l4", "Running 4 tests using 2 workers\n  ✓ run page shows two rounds (3.1s)\n  ✓ stepper colours the live round (1.2s)\n  ✓ superseded attempts are dimmed (0.9s)\n  ✓ step page opens from a card (1.4s)\n4 passed (7.2s)"), { dt: 20_000 }),
  ...deltas("b3", "Both blocking findings are resolved and the suite passes. Verdict: approve.", 700),
  H(usage("claude-opus-5", 10500, 1100, 71000), { dt: 300 }),
  M(attemptEnded(StepRunStatus.CLOSED, EvidenceKind.VERDICT)),
];

function deltas(block: string, msg: string, dt: number): Spec[] {
  const words = msg.split(" ");
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 3) chunks.push(words.slice(i, i + 3).join(" ") + (i + 3 < words.length ? " " : ""));
  return chunks.map((c, i) =>
    H(text(block, c, true, i === chunks.length - 1), { dt: i === 0 ? dt : 120 }),
  );
}

export const LIVE_STEP_RUN = "sr-19";

// Plays the live script: the first `already` records land at once (what the
// store has on record), the rest arrive on a timer. Stops one short of the
// end so the attempt stays running for as long as the page is open.
export function subscribeLive(onRecord: (a: Activity) => void): () => void {
  const startedAtMs = sr(LIVE_STEP_RUN).stepRun?.startedAt ? Number(sr(LIVE_STEP_RUN).stepRun!.startedAt!.seconds) * 1000 : Date.now();
  const all = build(LIVE_STEP_RUN, startedAtMs, live);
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
    const wait = body?.case === "text" && body.value.delta ? 90 : body?.case === "heartbeat" ? 4_000 : 2_600;
    timer = setTimeout(tick, wait);
  };
  timer = setTimeout(tick, 800);
  return () => timer && clearTimeout(timer);
}
