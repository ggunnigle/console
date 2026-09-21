---
title: "The workflows page: every version, and where its runs die"
kind: task
priority: p1
parent: epic
blocked_by:
- live-first
- "#7"
- "mill#cost-buckets"
- "stead#1"
labels:
- workflows
- playwright
number: 20
---

## Context

`docs/domain-model.md` §Funnel, §Addresses (`/workflows` with `?since=`); `docs/core-principles.md` §10, §5 (a number without a derivation is decoration). The prototype at `web/src/routes/workflows.index.tsx` and `web/src/components/workflows/Funnel.tsx` draws a versions table and a per-version funnel from step runs in the fake history. This node reads `ListWorkflows` with `all_versions` for the versions and `Cost` (`mill#cost-buckets`: per-step counts of reached, died, retried, revises, beside the totals) for the funnel, and adds the page to the sidebar.

The session working this has a browser (`stead#1`).

## Deliverables

- `web/src/routes/workflows.index.tsx`: loader declares `ListWorkflows` (`all_versions`, both scopes) and `Cost` with `since` from the URL and `by_step` grouped by workflow version; `?since=7|14|30` and `?unit`.
- `web/src/components/workflows/Funnel.tsx`: the versions table (runs, delivered, median time, cost per run, the step that killed most) and one funnel per version, each row a step in the workflow's order with reached as a bar, died, retried, revises, and cost; steps the window never reached render with a dash, not zero.
- The sidebar entry "Workflows" between Runs and Workers (`web/src/components/shell/Sidebar.tsx`); the subject map in `web/src/components/shell/subject.ts` names the screen.
- `web/e2e/workflows.spec.ts` against the scripted harness.

## Acceptance criteria

- [ ] `/workflows` lists the scripted workflow's name and version with the count of runs in the window and how many delivered, equal to what `ListRuns` reports for the same window.
- [ ] The funnel's "died" column for the scripted failure's step equals the count of failed scripted runs whose last step it was, and every other step's died is a dash.
- [ ] Changing `?since=7` to `30` changes the counts without a reload; a run ending during the window updates the funnel within two poll intervals with no navigation.
- [ ] `?unit=usd` shows dollars per run and per step equal to `mill cost --since` for the window, formatted as `docs/domain-model.md` §Usage says.
- [ ] An `UndecodableWorkflow` finding in `ListWorkflows` renders as a row naming the workflow id and the field, never as nothing.

## Scenarios

```gherkin
Scenario: A version regressed
  Given two versions of feature in the window, the older with three of four runs dying at review-plan
  When /workflows is open
  Then the older version's row says delivered 1/4 and dies at review-plan 3, and the newer's dies-at is a dash
```

## Notes

- The funnel's unit is the workflow version, keyed `name@version`. Do not merge versions by name; the regression story is the difference between them.
- Median time and delivered need the runs, not the buckets: `Cost` by run gives one bucket per run keyed by node reference; if it does not carry `ended_at` and status, read `ListRuns` for the window instead and say so in a comment.
- The prototype's `funnels()` in `web/src/domain/history.ts` computed these counts from step runs; it is deleted by `domain-index`, and this page must not reintroduce it. The counts are mill's.
