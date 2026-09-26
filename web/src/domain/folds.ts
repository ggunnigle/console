// mill/docs/activity.md §A web UI: the fold hierarchy is attempt → turn →
// tool call (+ result, + subagent subtree) → thinking. This turns a flat
// Activity list into that tree; deltas coalesce by block_id, results pair
// with calls by call_id, a check's or verb's start, output and end fold
// into one, and parent_call_id nests a subagent's records. Turn is a
// column on every record, so a turn is a filter, never an inference.
import type { Activity } from "@/gen/mill/v1/mill_pb";

type Body = Activity["body"];
type Case<K extends Body["case"]> = Extract<Body, { case: K }>;

export type Fold =
  | { type: "boundary"; a: Activity; body: Case<"attemptStarted" | "attemptEnded"> }
  | { type: "prompt"; a: Activity; text: string }
  | { type: "text"; a: Activity; text: string; streaming: boolean; thinking: boolean }
  | { type: "tool"; a: Activity; call: Case<"toolCall">; result?: Case<"toolResult">; resultAt?: Activity["at"]; resultRecord?: Activity; children: Fold[] }
  | { type: "usage"; a: Activity; body: Case<"usage"> }
  | { type: "heartbeat"; a: Activity; body: Case<"heartbeat"> }
  | { type: "verb"; a: Activity; started: Case<"verbStarted">; output: Chunk[]; ended?: Case<"verb">; endedAt?: Activity["at"] }
  | { type: "check"; a: Activity; started: Case<"checkStarted">; output: Chunk[]; ended?: Case<"check">; endedAt?: Activity["at"] }
  | { type: "gate"; a: Activity; body: Case<"gateFiled"> }
  | { type: "stderr"; a: Activity; text: string };

export type Chunk = { stream: string; data: string; at: Activity["at"] };

const decoder = new TextDecoder();

export function fold(records: Activity[]): Fold[] {
  const root: Fold[] = [];
  const tools = new Map<string, Extract<Fold, { type: "tool" }>>();
  const blocks = new Map<string, Extract<Fold, { type: "text" }>>();
  // The open check or verb in each list: output and the end attach to it.
  let openCheck: Extract<Fold, { type: "check" }> | undefined;
  let openVerb: Extract<Fold, { type: "verb" }> | undefined;

  const listFor = (a: Activity): Fold[] => {
    if (!a.parentCallId) return root;
    return tools.get(a.parentCallId)?.children ?? root;
  };

  for (const a of records) {
    const b = a.body;
    switch (b.case) {
      case "attemptStarted":
      case "attemptEnded":
        root.push({ type: "boundary", a, body: b });
        break;
      case "prompt":
        listFor(a).push({ type: "prompt", a, text: b.value.text });
        break;
      case "text":
      case "thinking": {
        const key = `${a.parentCallId}/${b.case}/${b.value.blockId}`;
        const existing = blocks.get(key);
        if (existing && b.value.delta) {
          existing.text += b.value.text;
          existing.streaming = !b.value.final;
        } else {
          const f: Extract<Fold, { type: "text" }> = { type: "text", a, text: b.value.text, streaming: b.value.delta && !b.value.final, thinking: b.case === "thinking" };
          blocks.set(key, f);
          listFor(a).push(f);
        }
        break;
      }
      case "toolCall": {
        const f: Extract<Fold, { type: "tool" }> = { type: "tool", a, call: b, children: [] };
        tools.set(b.value.callId, f);
        listFor(a).push(f);
        break;
      }
      case "toolResult": {
        const t = tools.get(b.value.callId);
        if (t) { t.result = b; t.resultAt = a.at; t.resultRecord = a; }
        else listFor(a).push({ type: "stderr", a, text: `orphan result for ${b.value.callId}` });
        break;
      }
      case "usage": listFor(a).push({ type: "usage", a, body: b }); break;
      case "heartbeat": listFor(a).push({ type: "heartbeat", a, body: b }); break;
      case "gateFiled": listFor(a).push({ type: "gate", a, body: b }); break;
      case "verbStarted":
        openVerb = { type: "verb", a, started: b, output: [] };
        listFor(a).push(openVerb);
        break;
      case "verbOutput":
        openVerb?.output.push({ stream: b.value.stream, data: decoder.decode(b.value.data), at: a.at });
        break;
      case "verb":
        if (openVerb) { openVerb.ended = b; openVerb.endedAt = a.endedAt ?? a.at; openVerb = undefined; }
        else listFor(a).push({ type: "stderr", a, text: `verb ${b.value.name} ended without a start` });
        break;
      case "checkStarted":
        openCheck = { type: "check", a, started: b, output: [] };
        listFor(a).push(openCheck);
        break;
      case "checkOutput":
        openCheck?.output.push({ stream: b.value.stream, data: decoder.decode(b.value.data), at: a.at });
        break;
      case "check":
        if (openCheck) { openCheck.ended = b; openCheck.endedAt = a.endedAt ?? a.at; openCheck = undefined; }
        else listFor(a).push({ type: "stderr", a, text: `check ended without a start` });
        break;
      case "harnessStderr": listFor(a).push({ type: "stderr", a, text: b.value.text }); break;
    }
  }
  return root;
}
