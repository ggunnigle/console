---
title: The transcript shows thinking, text as it types, subagents and whole results
kind: task
priority: p2
parent: epic
blocked_by:
- step-page
- "mill#15"
- "stead#1"
labels:
- step-page
- activity
number: 11
---

## Context

`mill/docs/activity.md` §Streaming text, §Subagents, §Caps, and the `thinking` row of the kinds table. `mill#15` makes the sidecar forward text and thinking as deltas with `block_id`/`delta`/`final`, carry `parent_call_id` for a subagent's records, and stop truncating tool results at 4,096 characters. The fold in `web/src/domain/folds.ts` already coalesces deltas by `block_id` and nests on `parent_call_id`, from the prototype's fake stream; this node confirms it against the real one and adds what only the real stream can show. The session has a browser (`stead#1`, `mill#19`): watch a block type before asserting on it.

## Deliverables

- `Transcript.tsx`: a text block whose last delta is not `final` renders with the caret and grows in place; a `thinking` block is collapsed by default and shows its word count; an `Agent` call's children render nested under it with the subagent's own tool calls and text, and the parent's result at the bottom; a tool result of several hundred KB renders in a scrolling block with its `bytes` and no truncation marker.
- `web/src/domain/folds.test.ts` gains cases from a captured real stream: a block with 40 deltas coalesces to one fold with the last delta's text; a subagent's `usage` does not open a fold at the top level; two interleaved blocks (parent text while the subagent runs) coalesce independently.
- `mill/tests/…`'s scripted harness (`mill#scripted-harness`) gains a script with deltas, a thinking block and an `Agent` call, so the browser spec has a run that exercises all three.
- `web/e2e/step-fidelity.spec.ts`.

## Acceptance criteria

- [ ] On a scripted step emitting text as 3-word deltas, the transcript shows the block growing and a caret at its end, then the caret gone when `final` arrives; the sealed attempt reopened later shows one block with the same text.
- [ ] A `thinking` record renders collapsed with "thinking · N words" and expands on click.
- [ ] A step running an `Agent` shows the subagent's `Grep` call and text nested under the `Agent` row, and the `Agent` row's own result beneath them; nothing of the subagent's appears at the top level.
- [ ] A 300 KB scripted tool result renders whole under an unfollowed read and with `truncated` under `follow`, expanding per `step-page`.
- [ ] `pnpm test` passes the new fold cases.

## Scenarios

```gherkin
Scenario: Text arrives in pieces and reads as one
  Given a live attempt whose block b1 arrives as deltas
  When each delta is rendered
  Then the block's text is the concatenation so far and the caret follows it, and after final the caret is gone
```

## Notes

- Deltas of one block may lag by up to L − 1 bytes behind the sidecar (the redaction hold-back, `docs/activity.md` §Redaction); a spec must not assert on timing, only on the final text.
- Subagent records carry the parent call's `turn` (§Turns); do not draw a turn divider inside a subagent subtree.
