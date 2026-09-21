---
title: "WatchRuns: the ledger's change stream from a cursor"
kind: task
priority: p1
labels:
- store
- stream
- console
number: 26
---

## Context

`docs/roadmap.md` O5 defers a `WatchRuns` stream "until a consumer asks". The console (`steading`, ADR-004 in its `docs/adrs/`) is the consumer: it keeps a query cache invalidated by a change stream, subscribed before its first fetch, and polls `Status` on an interval until this exists. `docs/ledger.md` §events describes the audit table and says "it is not a change stream for consumers; nothing subscribes to it". Dagger's `WatchEvents` (`proto/dagger/v1/service.proto`) is the shape to match: events after a cursor, filtered, with a bounded replay window and a distinct answer when the cursor has expired.

## Deliverables

- `proto/mill/v1/store.proto`: `rpc WatchRuns(WatchRunsRequest) returns (stream WatchRunsResponse)`. Request: an optional `cursor` (opaque string), optional `project`. Response: one event per message with `cursor`, `run_id`, `node_ref`, `step_run_id` (when the op is a step run's), `op` (the events table's ops: status changes, step run start and close, gate filed, park, cancel requested, usage posted), `occurred_at`; the first message on a fresh subscription carries the opening position and no event. A cursor older than the replay window is refused with `FailedPrecondition` and a message naming the window.
- The stream reads the `events` table (or an outbox, if the events table cannot carry a cursor index without partitioning; say which in `docs/ledger.md`) with a cursor of `(occurred_at, id)`; a replay window of a configurable number of hours, 24 by default; a keepalive every 30 s so a proxy does not close an idle stream.
- `docs/ledger.md` §events amended to say the table is read by `WatchRuns` from a cursor and what the window is; `docs/tools.md` gains `mill watch` (or `mill status --follow`) that prints events as they arrive, the CLI proof of the stream.
- Ginkgo specs: an event written during a subscription arrives once; a subscriber reconnecting from its last cursor sees no gap and no duplicate; a cursor past the window is refused with the named status; `project` filters.

## Acceptance criteria

- [ ] `buf lint` and `make lint-contract` pass; the new RPC is additive.
- [ ] `mill status --follow` (or `mill watch`) on a running worker prints a line for each step start and close as it happens, and resumes with no duplicate after `mill serve` is restarted.
- [ ] A subscriber with a cursor from beyond the window receives `FailedPrecondition` whose message names the window's length.
- [ ] `docs/ledger.md` §events no longer says nothing subscribes to it.

## Scenarios

```gherkin
Scenario: No gap between the opening position and the first fetch
  Given a subscriber that opens WatchRuns and holds the opening cursor before calling Status
  When a step closes between the cursor and the Status response
  Then the step's close arrives as an event after the cursor
```

## Notes

- The console invalidates by what an event names; it never reads an event's `before`/`after`. Keep the response small and do not attach the run.
- Fenced writes (`docs/ledger.md` Invariant 9) already serialise every mutation through the runs row lock, so the events table's `occurred_at` order within a run is the commit order; across runs a cursor of `(occurred_at, id)` is enough.
