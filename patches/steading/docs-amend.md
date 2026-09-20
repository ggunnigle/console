---
title: The architecture names Logs where it named StreamStepEvents
kind: chore
priority: p1
parent: epic
labels:
- docs
- activity
number: 3
---

## Context

`docs/architecture.md` §Streams and invalidation and §Testing, and `docs/domain-model.md` §Sources and §Consistency, describe mill's step record as `StreamStepEvents(step_run_id, after_seq)`: "a separate stream with a dense per-step sequence number: replay from a sequence, then tail." That was mill's `mill#7`, which is dropped. The contract that replaces it is `mill/docs/activity.md` §Reading: one server-streaming `Logs` RPC on `StoreService` carrying `Activity` records, narrowed by run, step and attempt, with `tail`, `follow`, a `Cursor` of `(step_run_id, seq)` for `after` and `before`, and `limit`. Filed as `mill#14`; the record's shape is `mill#13`; deltas, thinking and subagent lineage are `mill#15`.

Every later node on the step page cites these two documents. They have to be right first.

## Deliverables

- `docs/architecture.md`: the streams diagram names `Logs(run, step, attempt, after)` and the invalidation row says the step page appends `Activity` records; §Testing unchanged. The security table unchanged.
- `docs/domain-model.md` §Sources: mill's "changes arrive by" column names `StoreService.Logs` beside `WatchRuns`; §Consistency's second paragraph describes `Logs`'s cursor: a record has `(step_run_id, seq)`, `after` resumes, `before` pages, the stream ends with `attempt_ended` for a step or `RunEnd` for a run, and one that ends without either is resumed from the last `seq` held. §Deliberately absent, "Transcript content": the sentence about the sidecar becomes "the harness's own transcript is mill's twin, kept opaque".
- `docs/roadmap.md` M0: the mill line names the activity record (`mill#13`–`#17`) in place of "records each step's events with a dense sequence and streams them"; the "Deferred" table's "log backend" row points at `mill#16`.
- No other file. In particular not `docs/adrs/`.

## Acceptance criteria

- [ ] `grep -rn StreamStepEvents docs/` returns nothing.
- [ ] `grep -n "Logs" docs/architecture.md docs/domain-model.md` finds the stream named in §Streams and invalidation, §Sources and §Consistency.
- [ ] Every claim added is one `mill/docs/activity.md` makes at commit `c045a03`; nothing is asserted about `Logs` that the spec does not say.
- [ ] `docs/paper-test/derive.py` still runs unchanged: `python3 docs/paper-test/derive.py docs/paper-test/workload.json` exits 0.

## Notes

- Documents state current facts, not their history: no "was StreamStepEvents, now Logs" sentences. The commit message carries that.
- Do not restate `activity.md`'s semantics at length. Name the RPC, the cursor, and how a stream ends; link the rest.
