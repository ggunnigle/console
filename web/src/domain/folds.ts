// mill/docs/activity.md §A web UI: the fold hierarchy is attempt → turn →
// tool call (+ result, + subagent subtree) → thinking. This turns a flat
// Activity list into that tree; deltas coalesce by block_id, results pair
// with calls by call_id, a check's or verb's start, output and end fold
// into one, and parent_call_id nests a subagent's records. Turn is a
// column on every record, so a turn is a filter, never an inference.
import type { Activity, ActivityBody } from "@/fake/activity";

export type Fold =
  | { type: "boundary"; a: Activity; body: Extract<ActivityBody, { kind: "attempt_started" | "attempt_ended" }> }
  | { type: "prompt"; a: Activity; text: string }
  | { type: "text"; a: Activity; text: string; streaming: boolean; thinking: boolean }
  | { type: "tool"; a: Activity; call: Extract<ActivityBody, { kind: "tool_call" }>; result?: Extract<ActivityBody, { kind: "tool_result" }>; resultAt?: string; children: Fold[] }
  | { type: "usage"; a: Activity; body: Extract<ActivityBody, { kind: "usage" }> }
  | { type: "heartbeat"; a: Activity; body: Extract<ActivityBody, { kind: "heartbeat" }> }
  | { type: "verb"; a: Activity; started: Extract<ActivityBody, { kind: "verb_started" }>; output: Chunk[]; ended?: Extract<ActivityBody, { kind: "verb" }>; endedAt?: string }
  | { type: "check"; a: Activity; started: Extract<ActivityBody, { kind: "check_started" }>; output: Chunk[]; ended?: Extract<ActivityBody, { kind: "check" }>; endedAt?: string }
  | { type: "gate"; a: Activity; body: Extract<ActivityBody, { kind: "gate_filed" }> }
  | { type: "stderr"; a: Activity; text: string };

export type Chunk = { stream: "stdout" | "stderr"; data: string; at: string };

export function fold(records: Activity[]): Fold[] {
  const root: Fold[] = [];
  const tools = new Map<string, Extract<Fold, { type: "tool" }>>();
  const blocks = new Map<string, Extract<Fold, { type: "text" }>>();
  // The open check or verb in each list: output and the end attach to it.
  let openCheck: Extract<Fold, { type: "check" }> | undefined;
  let openVerb: Extract<Fold, { type: "verb" }> | undefined;

  const listFor = (a: Activity): Fold[] => {
    if (!a.parent_call_id) return root;
    return tools.get(a.parent_call_id)?.children ?? root;
  };

  for (const a of records) {
    const b = a.body;
    switch (b.kind) {
      case "attempt_started":
      case "attempt_ended":
        root.push({ type: "boundary", a, body: b });
        break;
      case "prompt":
        listFor(a).push({ type: "prompt", a, text: b.text });
        break;
      case "text":
      case "thinking": {
        const key = `${a.parent_call_id ?? ""}/${b.kind}/${b.block_id}`;
        const existing = blocks.get(key);
        if (existing && b.delta) {
          existing.text += b.text;
          existing.streaming = !b.final;
        } else {
          const f: Extract<Fold, { type: "text" }> = { type: "text", a, text: b.text, streaming: b.delta && !b.final, thinking: b.kind === "thinking" };
          blocks.set(key, f);
          listFor(a).push(f);
        }
        break;
      }
      case "tool_call": {
        const f: Extract<Fold, { type: "tool" }> = { type: "tool", a, call: b, children: [] };
        tools.set(b.call_id, f);
        listFor(a).push(f);
        break;
      }
      case "tool_result": {
        const t = tools.get(b.call_id);
        if (t) { t.result = b; t.resultAt = a.at; }
        else listFor(a).push({ type: "stderr", a, text: `orphan result for ${b.call_id}` });
        break;
      }
      case "usage": listFor(a).push({ type: "usage", a, body: b }); break;
      case "heartbeat": listFor(a).push({ type: "heartbeat", a, body: b }); break;
      case "gate_filed": listFor(a).push({ type: "gate", a, body: b }); break;
      case "verb_started":
        openVerb = { type: "verb", a, started: b, output: [] };
        listFor(a).push(openVerb);
        break;
      case "verb_output":
        openVerb?.output.push({ stream: b.stream, data: b.data, at: a.at });
        break;
      case "verb":
        if (openVerb) { openVerb.ended = b; openVerb.endedAt = a.ended_at ?? a.at; openVerb = undefined; }
        else listFor(a).push({ type: "stderr", a, text: `verb ${b.name} ended without a start` });
        break;
      case "check_started":
        openCheck = { type: "check", a, started: b, output: [] };
        listFor(a).push(openCheck);
        break;
      case "check_output":
        openCheck?.output.push({ stream: b.stream, data: b.data, at: a.at });
        break;
      case "check":
        if (openCheck) { openCheck.ended = b; openCheck.endedAt = a.ended_at ?? a.at; openCheck = undefined; }
        else listFor(a).push({ type: "stderr", a, text: `check ended without a start` });
        break;
      case "harness_stderr": listFor(a).push({ type: "stderr", a, text: b.text }); break;
    }
  }
  return root;
}
