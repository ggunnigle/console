import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import {
  ActivitySchema,
  ActivitySource,
  CheckResultSchema,
  CheckStartedSchema,
  OutputSchema,
  TextSchema,
  ThinkingSchema,
  ToolCallSchema,
  ToolResultSchema,
  type Activity,
} from "@/gen/mill/v1/mill_pb";
import { ProcessExitSchema } from "@/gen/harness/v1/harness_pb";
import { fromMs } from "./time";
import { fold } from "./folds";

// Fixtures built the way web/src/fake's build.ts/activity.ts build Activity
// records: create(ActivitySchema, {...}) with one real body message per
// case, never a hand-rolled shape.
let seq = 0;
const record = (
  stepRunId: string,
  body: Activity["body"],
  opts: { parentCallId?: string; source?: ActivitySource; turn?: number } = {},
): Activity =>
  create(ActivitySchema, {
    stepRunId,
    seq: BigInt(++seq),
    at: fromMs(1_700_000_000_000 + seq * 1_000),
    source: opts.source ?? ActivitySource.HARNESS,
    turn: BigInt(opts.turn ?? 1),
    parentCallId: opts.parentCallId ?? "",
    bytes: 0n,
    truncated: false,
    body,
  });

describe("fold", () => {
  it("a toolResult pairs with its toolCall by call_id", () => {
    const call = record("sr-1", { case: "toolCall", value: create(ToolCallSchema, { callId: "c1", name: "Bash", arguments: { command: "ls" } }) });
    const result = record("sr-1", { case: "toolResult", value: create(ToolResultSchema, { callId: "c1", content: "file.txt", isError: false }) });

    const folds = fold([call, result]);

    expect(folds).toHaveLength(1);
    expect(folds[0]).toMatchObject({ type: "tool", call: { value: { callId: "c1" } }, result: { value: { callId: "c1", content: "file.txt" } } });
  });

  it("parent_call_id nests a subagent's records under the parent tool", () => {
    const parentCall = record("sr-1", { case: "toolCall", value: create(ToolCallSchema, { callId: "p1", name: "Agent", arguments: {} }) });
    const nestedCall = record("sr-1", { case: "toolCall", value: create(ToolCallSchema, { callId: "n1", name: "Grep", arguments: {} }) }, { parentCallId: "p1" });
    const nestedText = record("sr-1", { case: "text", value: create(TextSchema, { blockId: "b1", text: "found it", delta: false, final: true }) }, { parentCallId: "p1" });

    const folds = fold([parentCall, nestedCall, nestedText]);

    expect(folds).toHaveLength(1);
    const parent = folds[0];
    if (parent.type !== "tool") throw new Error("expected a tool fold");
    expect(parent.children).toHaveLength(2);
    expect(parent.children[0]).toMatchObject({ type: "tool", call: { value: { callId: "n1" } } });
    expect(parent.children[1]).toMatchObject({ type: "text", text: "found it" });
  });

  it("text/thinking deltas with the same block_id coalesce", () => {
    const first = record("sr-1", { case: "thinking", value: create(ThinkingSchema, { blockId: "t1", text: "Let me ", delta: true, final: false }) });
    const second = record("sr-1", { case: "thinking", value: create(ThinkingSchema, { blockId: "t1", text: "check the diff.", delta: true, final: true }) });

    const folds = fold([first, second]);

    expect(folds).toHaveLength(1);
    expect(folds[0]).toMatchObject({ type: "text", thinking: true, streaming: false, text: "Let me check the diff." });
  });

  it("output and the end attach to the open check", () => {
    const started = record("sr-1", { case: "checkStarted", value: create(CheckStartedSchema, { command: ["scripts/clean-tree"] }) }, { source: ActivitySource.CHECK, turn: 0 });
    const out1 = record("sr-1", { case: "checkOutput", value: create(OutputSchema, { stream: "stderr", data: new TextEncoder().encode("dirty\n") }) }, { source: ActivitySource.CHECK, turn: 0 });
    const ended = record("sr-1", { case: "check", value: create(CheckResultSchema, { exit: create(ProcessExitSchema, { status: 1 }), reason: "exit status 1" }) }, { source: ActivitySource.CHECK, turn: 0 });

    const folds = fold([started, out1, ended]);

    expect(folds).toHaveLength(1);
    const check = folds[0];
    if (check.type !== "check") throw new Error("expected a check fold");
    expect(check.output).toEqual([{ stream: "stderr", data: "dirty\n", at: out1.at }]);
    expect(check.ended?.value.reason).toBe("exit status 1");
  });
});
