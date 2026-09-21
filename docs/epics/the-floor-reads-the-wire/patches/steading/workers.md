---
title: "The workers page: lanes of what each worker holds, and one worker's runs"
kind: task
priority: p2
parent: epic
blocked_by:
- runs-index
- "stead#1"
labels:
- workers
- playwright
number: 19
---

## Context

`docs/domain-model.md` §Worker (a worker is not an entity; a lane holds the running or selecting runs carrying its `worker_ref`; a waiting or parked run is in no lane; an idle worker cannot be shown), §Addresses (`/workers`, `/workers/{worker_ref}`); `docs/core-principles.md` §10, §6. The prototype at `web/src/routes/workers.index.tsx` and `web/src/components/workers/WorkerLanes.tsx` draws lanes from the fake fleet; `web/src/routes/workers.$ref.tsx` is a placeholder. This node reads `Status` through the same queries the index uses, and `Inspect` for one worker's heartbeats.

The session working this has a browser (`stead#1`).

## Deliverables

- `web/src/routes/workers.index.tsx`: lanes from `Status`, one per distinct `worker_ref` on a running or selecting run, plus a "no worker" lane for selecting runs with none; each card the index's row (ref, title, strip, where, the sentence, elapsed and cost) and idle time since the last step event only on running runs. A line says an idle worker is a fact mill does not serve.
- `web/src/routes/workers.$ref.tsx`: the runs carrying the ref from `Status` (live) and, when `ListRuns` exists, the ended ones in a window; and the heartbeats of its live runs' open attempts from `Inspect`, as a list of when and which attempt. Nothing else is claimed about the worker.
- The index's worker link and the run header's worker link land on `/workers/{ref}`; the worker page's rows link back to `/runs?worker={ref}`.
- `web/e2e/workers.spec.ts` against the scripted harness.

## Acceptance criteria

- [ ] With the scripted run running, `/workers` shows one lane named by the worker's ref holding that run, and no other lane.
- [ ] When the run reaches a gate and becomes waiting, the run leaves the lane within two poll intervals with no navigation, and the lane stays with "nothing claimed" (not "idle").
- [ ] `/workers/<ref>` lists the run and its open attempt's heartbeats as mill recorded them (`RecordHeartbeat`), and links to `/runs?worker=<ref>`.
- [ ] `grep -rn "idle" web/src/routes/workers* web/src/components/workers` matches only the per-run "idle" duration on running cards and the sentence saying idle workers are not served.

## Scenarios

```gherkin
Scenario: A parked run holds no worker
  Given a run parked on retries whose last worker_ref is W
  When /workers is open
  Then W's lane does not contain the run, and the run is on /runs under "needs a person"
```

## Notes

- Do not derive a roster from history: a worker that ran something last week and holds nothing now is not a lane. When mill serves a worker fact, the lane list changes; nothing else does.
- Heartbeats are per step run (`StepRunDetail.heartbeats` from `Inspect`), not per worker; the worker page lists them under the run and attempt they belong to.
