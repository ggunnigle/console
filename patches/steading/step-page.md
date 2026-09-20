---
title: "The step page reads the Logs stream: tail, follow, page, resume"
kind: task
priority: p1
parent: epic
blocked_by:
- run-page
- "mill#14"
- "stead#1"
labels:
- step-page
- activity
- playwright
number: 10
---

## Context

`mill/docs/activity.md` §Reading (the `Logs` RPC, its semantics, and §A web UI: "a step page opens on `tail`, pages up with `before`, expands a cut body with `limit` 1, and resumes after a reconnect with `after`"); `docs/domain-model.md` §Consistency; `docs/architecture.md` §Streams and invalidation as amended by `docs-amend`. The prototype's step page (`web/src/routes/runs.$id.steps.$stepRunId.tsx`, `web/src/components/step/*`) folds a fake stream (`web/src/fake/activity.ts`, `useActivity.ts`) shaped after the spec at `c045a03`. `mill#14` serves the real one. This node replaces the fake source with `Logs` and gives the page the four behaviours the spec names. `?tab=transcript|evidence|cost` as today.

Deltas, thinking and subagent lineage are `mill#15` and `step-fidelity`; this node renders what the record carries and does not wait for them.

The session working this node has a browser (`stead#1`, `mill#19`): open the running step and watch the tail arrive; a stream bug shows up in a browser long before a spec names it.

## Deliverables

- `make bump-protos` to a mill commit carrying `Logs`, `LogsRequest`, `Cursor`, `LogsResponse`, `RunEnd`, `GateRef` and `Activity`; `web/src/gen` regenerated and committed.
- `web/src/services/mill/logs.ts`: `useStepActivity(runId, step, attempt)` over the server stream. On open: `Logs{id, step, attempt, tail: 200, follow: true}` — the request is sent before any other query for the step (a `Logs` response arriving is what lets the page's `Inspect` for the attempt fetch; the hook exposes `ready` like the watch hook). It holds an ordered window of `Activity` by `seq`. `loadBefore()` sends `Logs{…, before: first, limit: 200}` unfollowed and prepends. `expand(seq)` sends `Logs{…, after: seq−1, limit: 1}` and replaces the truncated record. A stream that closes without `attempt_ended` (or `RunEnd`) reopens with `after: last` and continues; one that closes with either is done and the hook says so.
- `web/src/components/step/Transcript.tsx`: the fold from `web/src/domain/folds.ts` over the window; a "load earlier" affordance at the top when the first record's `seq` is greater than 1; a truncated body shows its `bytes` and an "expand" that calls `expand`; the stream's state (live / ended / reconnecting) in the footer line; a `tool_call` with no result after `attempt_ended` renders as interrupted.
- `web/src/fake/activity.ts` and `useActivity.ts` deleted; `web/src/fake` is gone.
- `web/e2e/step-page.spec.ts` against the scripted run.

## Acceptance criteria

- [ ] Opening a running step's page shows its last records first and appends as the scripted harness emits; the first request the page makes for the step is `Logs` (asserted from the binary's proxy log or Playwright's request list).
- [ ] Scrolling to the top of an attempt with more than 200 records loads the 200 before them in order, with no duplicate `seq` and no gap.
- [ ] Stopping `mill serve` mid-stream shows "reconnecting"; starting it again resumes from the last `seq` held with no duplicate and no gap; the spec asserts on the rendered `seq` set.
- [ ] A record served with `truncated` (a scripted result over 64 KiB under `follow`) shows its size and expands to the whole body on click.
- [ ] `attempt_ended` ends the stream and the footer says so; the page does not reopen it.
- [ ] `grep -rn "src/fake" web/src` returns nothing and `web/src/fake` does not exist.
- [ ] The model's text renders as Markdown and a `<script>` in a scripted text block renders as text (R11 of `docs/epics/the-run-on-the-wire.md` is the reason; cite `web/src/components/ui/Markdown.tsx`'s comment).

## Scenarios

```gherkin
Scenario: Tail, then follow
  Given a running scripted attempt with 300 records on record
  When the step page opens
  Then it shows records 101–300 and appends 301 as it arrives

Scenario: Resume after a drop
  Given the page holding records through seq 340 and mill serve restarted
  When the stream reopens
  Then the next record rendered is seq 341

Scenario: A cut body, whole on demand
  Given a followed stream that cut a 100 KiB tool result at 64 KiB
  When expand is clicked
  Then the record is replaced by the same seq with truncated false and the full content
```

## Notes

- Connect-ES server streams are async iterables; abort with an `AbortController` on unmount, and treat an `AbortError` as a clean close, not a drop.
- `before` and `limit` are refused with `follow`; the paging request is a second, unfollowed call, not a change to the open stream.
- The stream ends with `RunEnd` only when the request had no `step`; with `step` set it ends with `attempt_ended` and no `RunEnd`. The page always sets `step` and `attempt`.
- The spec's `seq` assertions need the records' `seq` in the DOM: put it on each row as `data-seq`.
