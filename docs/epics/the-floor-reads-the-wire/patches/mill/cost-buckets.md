---
title: "Cost by day, and per-step outcome counts beside the totals"
kind: task
priority: p1
labels:
- store
- cost
- console
number: 23
---

## Context

`Cost` (`proto/mill/v1/store.proto`) rolls a window of usage up by run, workflow, step and model, in one pass over the usage rows (`internal/cli/read.go` `runCost`, `fillByModel`). It has no time axis, and its by-step buckets carry totals only. The console (`steading`) needs two things from the same pass: usage bucketed by day for a day strip and a burndown, and per step of a workflow version the counts that make a funnel: how many runs reached the step, how many died at it, how many needed more than one attempt, and how many rounds its verdicts opened. `steading`'s `docs/roadmap.md` M0 names "buckets cost over time" among mill's preconditions. Computing the funnel in the console would be one `Inspect` per run in the window.

## Deliverables

- `proto/mill/v1/store.proto`: `CostRequest` gains `until` and `bucket` (none, day); `CostResponse` gains `by_day` (one `CostBucket` per day in the window, keyed by the date, present when `bucket` is day) and `by_step` buckets gain a `StepCounts` message: `reached`, `passed`, `died`, `retried`, `revises`, `attempts`. `by_step` is keyed by `name@version` and step name so two versions of one workflow are distinct buckets; `by_workflow` keeps its key.
- The counts, from the step runs in the window: `reached` counts runs with at least one attempt of the step; `passed` runs with a closed attempt; `died` runs whose latest step run is this step and whose status is failed or abandoned; `retried` runs with more than one attempt; `revises` step runs whose `feedback_from` names an attempt of this step; `attempts` all attempts.
- `mill cost` prints `by_day` when `--bucket day` is given, and the counts as columns of the STEP section; `docs/tools.md` and `docs/ledger.md` §usage document them.
- Ginkgo specs over a seeded window: a run failing at `review` after a revise round counts `reached` on every step it started, `died` 1 on `review`, `revises` 1 on `review`, `retried` 1 on `implement`; a day bucket sums to the by-model total.

## Acceptance criteria

- [ ] `buf lint` and `make lint-contract` pass; the additions are additive.
- [ ] `mill cost --since 7d --bucket day` prints one row per day whose tokens sum to the MODEL section's total.
- [ ] `mill cost --since 7d` STEP rows carry `REACHED DIED RETRIED REVISES`, and for the seeded run above the numbers are as the spec states.
- [ ] Two versions of one workflow in the window produce separate STEP groups keyed by version.

## Scenarios

```gherkin
Scenario: Where a version's runs die
  Given four runs of feature@v1 in the window, three failed at review-plan after exhausting retries
  When Cost is asked for the window
  Then by_step[feature@v1/review-plan].counts.died is 3 and every other step's died is 0
```

## Notes

- "Died at" is the run's last step run by `started_at`, not the last failed attempt: an abandoned run's last attempt is aborted, and it died there.
- Keep the four sections and the day buckets in one query pass, as today: the console shows the funnel beside the totals and they must agree by construction.
