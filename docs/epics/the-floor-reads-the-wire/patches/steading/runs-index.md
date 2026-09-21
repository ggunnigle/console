---
title: "The runs index reads Status, sorts by need, and moves without a reload"
kind: task
priority: p1
parent: epic
blocked_by:
- domain-index
- "#7"
- "#8"
- "#6"
- "stead#1"
labels:
- runs-index
- playwright
- live
number: 15
---

## Context

`docs/core-principles.md` §10 (live first), §2 (state is the URL), §5; `docs/domain-model.md` §Explanation, §Attention, §Addresses (`/runs` with `?project=&status=&worker=&node=&need=`), §Worker; `docs/architecture.md` §Streams and invalidation. The prototype at `web/src/routes/runs.index.tsx`, `web/src/components/runs/{RunsFeed,RunsTable,Filters,StepStrip,shared}.tsx`, `web/src/components/run/StepPopover.tsx` and `web/src/components/ui/HoverCard.tsx` draws the feed (default) and the table (a tab) from `web/src/fake/fleet.ts`. This node points them at the wire: `Status` through the mill service module (`steading#7`) for the rows, `GetWorkflow` for each run's workflow, dagger's `GetNode` for gate titles and node status, and the watch hook for change. The fake fleet is deleted. The run page node (`steading#8`) said the index "lists `Status`'s runs with the title Live runs until `ListRuns` exists"; this node replaces that index.

The session working this has a browser (`stead#1`). Look at the page at the binary's address before closing a criterion.

## Deliverables

- `web/src/routes/runs.index.tsx`: loader declares `Status` and, for the runs it returns, `GetWorkflow` per distinct workflow id and `GetNode` per distinct gate node id and node ref, through the service modules; search params `show=table`, `project`, `status` (mill's `RunStatus` values), `worker`, `node`, `need=person`, `unit`, validated; no other state.
- `web/src/components/runs/*`: props are generated messages and `Explanation`s; the feed and the table read one `explained` list; the filters render the workers and projects present in the rows; the "needs a person" chip counts over the same pool and filters as the list.
- `web/src/components/runs/StepStrip.tsx` and `web/src/components/run/StepPopover.tsx` over `StepRunDetail[]` and the workflow; the popover's attempts show evidence from `Evidence`, duration, and cost in the current unit; a cell links to the step's latest attempt.
- The watch hook's invalidation rules (`web/src/services/mill/watch.ts`) name `runs` and `run(id)` for a changed row, so the index refetches `Status` on change; the shell footer's stale state is visible from the index.
- `web/src/fake/fleet.ts`, `synth.ts` deleted; `history.ts` stays until `runs-history`.
- `web/e2e/runs-index.spec.ts` against the scripted harness.

## Acceptance criteria

- [ ] With the scripted run on its implement step, `/runs` shows it under "moving" with the sentence "step implement to produce artifact evidence" and the strip's implement cell lit; `?show=table` shows the same row in the table with the same sentence.
- [ ] When the worker moves the run to its plan-approval gate, the row moves to "needs a person" and names the gate's reference and title within two poll intervals, with no navigation; the spec asserts with `expect.poll` and never calls `page.reload()`.
- [ ] `?need=person` shows only that group and the chip's count equals the rows shown; `?worker=<ref>` and `?node=<ref>` filter, and `?status=waiting` uses mill's value.
- [ ] Hovering a strip cell opens the card naming the step, its evidence kind, tries used of allowed, and each attempt's evidence; clicking the cell navigates to `/runs/{id}/steps/{step_run_id}` of the latest attempt.
- [ ] With `dg serve` stopped, gate rows show the gate's id in place of its title and the page says dagger is unreachable; nothing else degrades.
- [ ] `grep -rn "fake/fleet\|fake/synth" web/src` returns nothing; the phone layout (below `md`) shows the feed as a single column with no horizontal scroll.

## Scenarios

```gherkin
Scenario: A run needs a person without anyone refreshing
  Given the runs index open on a run under "moving"
  When the worker files the run's gate and the run becomes waiting
  Then the row is under "needs a person" naming the gate, and the document was not reloaded

Scenario: The chip agrees with the list
  Given three runs that need a person and a worker filter that keeps one of them
  When ?need=person&worker=<ref> is open
  Then one row is shown and the chip says 1
```

## Notes

- `Status` returns non-terminal runs by default. Ask for every status the filter names, and do not ask for done runs here: ended runs are `/runs/history`'s.
- The need of a failed run depends on dagger's node status and on other runs of the node (§Attention); `Status` does not list a later generation once it ended, so a failed run whose node is closed is `ended` and a failed run on an open node with no live later generation is `person`. Say this in a comment where `superseded` is computed.
- The unit switch renders here but dollars arrive with the `unit-switch` node; until then the switch shows tokens only and says the dollar figure is filed.
- The reviewer's traps from the prototype, already fixed there and not to be reintroduced: nested anchors inside a row link; a chip that counts a different pool than the list; a sentence on an ended run; `max-width` on a table cell (ignored by browsers; put it on an inner element).
