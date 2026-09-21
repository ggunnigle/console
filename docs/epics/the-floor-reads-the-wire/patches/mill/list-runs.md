---
title: "ListRuns: ended runs by filter and window, in keyset pages"
kind: task
priority: p1
labels:
- store
- console
number: 24
---

## Context

`Status` (`proto/mill/v1/store.proto`) lists runs by state, non-terminal by default, unpaged, ordered by last update: the operator's summary. The console's run history (`steading`) needs the runs that ended in a window, filtered, ordered by when they ended, in pages, with enough on each row to say what the run came to without an `Inspect` per row. `docs/roadmap.md` in `steading` counts "lists runs in pages" among mill's M0 preconditions. `mill/docs/ledger.md` §runs holds every field this needs.

## Deliverables

- `proto/mill/v1/store.proto`: `rpc ListRuns(ListRunsRequest) returns (ListRunsResponse)`. Request: `statuses` (empty means every terminal state), `project`, `node_ref`, `worker_ref`, `workflow_id`, `ended_after` and `ended_before` timestamps, `limit` (ceiling 200, default 50), `cursor` (opaque, from the previous response), `view` (refs, summary, full). Response: `runs` as `RunSummary`, `next_cursor` (empty when there is no more), and the `findings` `Status` carries for undecodable workflows.
- `RunSummary` gains two derived fields, computed in the same query as `current_step`: `last_step` and `last_step_status` (the step run with the latest `started_at`, what a failed or abandoned run stopped at) and `rounds` (one plus the count of step runs whose `feedback_from` is set, `steading`'s round derivation). `Status` and `Inspect` carry them too, since they share the type.
- Ordering by `(ended_at desc, id desc)`; the cursor encodes the last row's pair.
- `mill status` gains `--ended` and `--since` that call `ListRuns` and print the same columns plus `LAST STEP` and `ROUNDS`; `docs/tools.md` documents them.
- Ginkgo specs: a window excludes a run that ended a second before it; paging by cursor yields every run once with no overlap at a boundary of equal `ended_at`; `node_ref` returns every generation.

## Acceptance criteria

- [ ] `buf lint` and `make lint-contract` pass; the additions to `RunSummary` are additive.
- [ ] `mill status --ended --since 7d` prints the ended runs of the week newest first with `LAST STEP` and `ROUNDS` columns, and a second page with the printed cursor contains none of the first.
- [ ] For a run that failed at `review` after one revise round, `ListRuns` reports `last_step` `review`, `last_step_status` `failed`, `rounds` 2, matching `mill inspect`.
- [ ] `limit` above 200 is clamped, and the response says so in a finding or the CLI in a line.

## Scenarios

```gherkin
Scenario: Two runs ended in the same second
  Given runs A and B with equal ended_at and limit 1
  When the first page is fetched and then the second with its cursor
  Then A and B each appear exactly once
```

## Notes

- `ended_at` is null on a live run; `ListRuns` with a non-terminal status in `statuses` orders those by `updated_at` and says so in the proto comment, so the console can list live runs through one RPC later if it wants.
- The rounds count is the console's derivation restated for a row; keep the definition in one place (the query) and cite `steading`'s domain model in the comment so the two do not drift.
