---
title: "The watch hook reads WatchRuns instead of polling Status"
kind: task
priority: p1
parent: epic
blocked_by:
- "#7"
- "mill#watch-runs"
labels:
- services
- mill
- live
number: 18
---

## Context

`docs/adrs/004-server-state-is-the-services-streams.md`; `docs/architecture.md` §Streams and invalidation; `docs/core-principles.md` §10. `web/src/services/mill/watch.ts` (`steading#7`) exposes `useMillWatch()` returning `{ position, invalidate }`, implemented over a `Status` poll, with a comment at its top naming the seam where `WatchRuns` replaces it. Mill now serves `WatchRuns` (`mill#watch-runs`): a stream of run events after a cursor, each naming the run, the step run when there is one, and the op, with a bounded replay window and a distinct error when the cursor has expired.

This node changes one file's implementation and none of its callers.

## Deliverables

- `web/src/services/mill/watch.ts`: on mount, open `WatchRuns` with no cursor, take the opening position from the first response (or the stream's header, as the proto gives it), and resolve `ready`; on each event invalidate by the rules: `run(id)`, `runs`, `history`, `worker(ref)`, `workflows`, `inbox`, `home` for what the event names. On a dropped stream reconnect from the last cursor with jittered backoff and mark the position stale meanwhile; on the expired-cursor error, invalidate everything, resubscribe from now, and set a `resynced` flag the shell footer shows for one render cycle. The poll code is deleted; the interval constant is gone.
- `web/src/services/mill/watch.test.ts`: the same state machine over a mocked stream (the one mock the principles allow): subscribe-before-fetch, one event invalidates exactly the keys named, a dropped stream reconnects from the cursor, an expired cursor refetches everything and shows it, unmount closes the stream.
- The shell footer shows "resynced" once after an expired cursor and "stale" while reconnecting.

## Acceptance criteria

- [ ] `grep -n "setInterval\|Status" web/src/services/mill/watch.ts` matches nothing; the file's top comment says it reads `WatchRuns`.
- [ ] `pnpm test` runs `watch.test.ts` and it proves the five behaviours above.
- [ ] On the runs index with the scripted run in flight, a step change lands on screen within one second of mill's event (the browser spec measures from the event's `occurred_at` to the DOM change).
- [ ] Stopping `mill serve` shows stale in the footer within the backoff's first step; restarting it clears stale with no reload and no duplicate rows.
- [ ] No file outside `web/src/services/mill/` changed in this node's diff (`git diff --stat`).

## Scenarios

```gherkin
Scenario: The cursor expired while the laptop slept
  Given the hook holds a cursor older than mill's replay window
  When the stream reconnects and mill answers that the cursor expired
  Then every visible query is refetched, the stream resumes from now, and the footer says resynced
```

## Notes

- Subscribe before you fetch: `ready` resolves only after the opening position is held. A query requested before that is deferred, exactly as the poll version did.
- Events are invalidations, not data. Do not write an event's fields into the cache; refetch what it names.
- The history page's key is invalidated by any run reaching a terminal status, since it reads a window ordered by `ended_at`.
