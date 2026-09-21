---
title: "Run history reads ListRuns: by day, by node, a window, and pages"
kind: task
priority: p1
parent: epic
blocked_by:
- runs-index
- "mill#list-runs"
- "stead#1"
labels:
- runs-index
- history
- playwright
number: 16
---

## Context

`docs/domain-model.md` §Outcome, §Lineage, §Addresses (`/runs/history` with `?since=&day=&group=day|node&limit=` and the reserved filters); `docs/core-principles.md` §10, §2, §5. The prototype at `web/src/routes/runs.history.tsx` and `web/src/components/runs/RunsHistory.tsx` draws the day strip, the by-day list and the by-node lineage from `web/src/fake/history.ts`. This node points them at `ListRuns` (`mill#list-runs`: filters, a window on `ended_at`, keyset paging, `RunSummary` rows with the last step and the round count) and deletes the last fake.

The session working this has a browser (`stead#1`).

## Deliverables

- `web/src/routes/runs.history.tsx`: loader declares `ListRuns` with statuses done, failed, abandoned, `ended_after` from `since` (7, 14 or 30 days; 14 default), the reserved filters, `order` newest ended first, and `limit` from the URL (25 default, raised by "show more"); `day` narrows to one day client-side within the page. `GetWorkflow` per distinct workflow id for the strip and the outcome's step kind.
- `web/src/components/runs/RunsHistory.tsx`: the day strip over every row in the window (not the page), scrubbing to `?day=`; by day with the outcome line (died at step, tries used of allowed; or the rounds); by node with the generation chain and cross-generation time and cost; "show more" links to the next `limit`.
- Filters shared with the index (`web/src/components/runs/Filters.tsx`); `status` here offers only the three ended values.
- `web/src/fake` deleted entirely.
- `web/e2e/runs-history.spec.ts` against the scripted harness, which is run twice: once to a failure at a known step and once to done as generation 2 of the same node.

## Acceptance criteria

- [ ] `/runs/history?since=7&status=failed` lists the failed scripted run newest first with "died at <step> n/m" naming the scripted failure's step; the day strip's column for today shows one failed segment.
- [ ] `?group=node` shows the scripted node with `g1 failed at <step> → g2 done`, "delivered", and a time and cost that equal the two runs' sums.
- [ ] `?day=<today>` keeps only today's rows and the strip marks the column; clicking the column again clears `day`.
- [ ] With more rows than `limit`, "show more" appends the next page and the URL carries the new `limit`; a shared link with that URL shows the same rows.
- [ ] A run that ends while the page is open appears at the top within two poll intervals, with no navigation (`expect.poll`, no `page.reload()`).
- [ ] `test -d web/src/fake` fails; `grep -rn "fake/" web/src` returns nothing.

## Scenarios

```gherkin
Scenario: A rerun's cost is the node's
  Given node N with generation 1 failed at review (cost a) and generation 2 done (cost b)
  When /runs/history?group=node is open
  Then N's row shows one chain g1 → g2 and a cost of a + b

Scenario: The strip counts the window, the list shows the page
  Given 60 ended runs in the window and limit 25
  When /runs/history is open
  Then the strip's totals say 60 runs and the list shows 25 with "show more"
```

## Notes

- `ListRuns` pages by keyset `(ended_at, id)`; "show more" asks with the last row's cursor and a larger `limit` in the URL is how the page is rebuilt from a link. Do not hold the cursor in component state.
- The outcome's step kind and retries come from the run's workflow (`GetWorkflow`), not from `ListRuns`; cache the workflow queries by id, there are few versions.
- The day strip needs every row in the window for its counts; ask `ListRuns` with `view: refs` (or the smallest view the node gives) for the strip and the full page for the list, or use `Cost` by day if that lands first. Say which in a comment.
