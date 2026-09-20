---
title: Cancel and rerun on the run page, confirmed by the stream
kind: task
priority: p2
parent: epic
blocked_by:
- run-page
- "stead#1"
labels:
- run-page
- verbs
number: 9
---

## Context

`docs/core-principles.md` §6: an action is a request, and the screen shows the wait until the stream confirms it. `docs/domain-model.md` §Sources: the console asks `WhoAmI` and shows or hides verbs by what the service says; authorization is the service's. Mill's `StoreService.Cancel` stops the current step and leaves the run resumable; `Rerun` redoes from a named step, keeping generation, branch and sessions (`mill/docs/tools.md` §cancel, §rerun). Both need the `operator` role. The prototype's header has the two buttons with no behaviour.

The session working this node has a browser (`stead#1`, `mill#19`): click the verbs yourself against the scripted run before writing the spec that clicks them.

## Deliverables

- `web/src/services/mill/mutations.ts`: `useCancel`, `useRerun` as Connect-Query mutations; on success nothing is written to the cache — the watch hook's next tick is what changes the screen.
- `web/src/components/run/RunHeader.tsx`: cancel is enabled for `running` and `selecting`; rerun opens a small chooser of the workflow's steps up to the current one and calls `Rerun(id, step)`. Between the request and the watch hook observing the run's status change, the button shows a pending state and is disabled; a refusal shows the service's message inline (the role table's, verbatim) and re-enables.
- `WhoAmI` on mill decides whether the buttons render at all: a `reader` sees neither.
- `web/e2e/run-verbs.spec.ts`.

## Acceptance criteria

- [ ] Clicking cancel on the scripted run shows the pending state and, within two poll intervals of mill reporting the run cancelled, the header's status badge and the stepper reflect it; no local state ever showed "cancelled" before the wire did (the spec reads the badge immediately after the click and asserts it is still `running` with a pending button).
- [ ] Rerun from `implement` on a done scripted run produces a run whose `Inspect` shows `implement` attempt N+1 and the page shows a new round when `feedback_from` is set, or a new attempt otherwise.
- [ ] As a uid mill resolves to `reader`, the buttons are absent; as one it refuses for another reason, the refusal's message is shown verbatim.
- [ ] `grep -rn "setQueryData\|optimistic" web/src` returns nothing.

## Scenarios

```gherkin
Scenario: A verb is a request
  Given a running scripted run and an operator principal
  When cancel is clicked
  Then the button is pending and the status still reads running, until Status reports cancel_requested or a terminal status, and then the screen follows
```

## Notes

- `Rerun`'s semantics are mill's (`mill/docs/tools.md` §rerun); the chooser offers only steps the ledger has an attempt for. Restart is not offered (the MCP instructions say so and so does the CLI).
- The role comes from the unix peer in local mode; the suite runs the binary as the test user, which mill resolves as `operator` when that uid is named in its config. The e2e setup names it.
