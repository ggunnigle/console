---
title: "Live first is the tenth principle, and the floor's derivations are in the domain model"
kind: chore
priority: p1
parent: epic
labels:
- docs
- live
number: 13
---

## Context

`docs/core-principles.md` has nine principles, each a decision filter with a "says no to". `docs/adrs/004-server-state-is-the-services-streams.md` decides how a screen stays current (a query cache invalidated by the services' streams, subscribed before the first fetch) but no principle says the outcome: that a screen is never stale and never asks to be refreshed. Without it the cheapest reading of the ADR is "poll the lists that matter", and a chart, a funnel or a lane is the screen a builder leaves static.

`docs/domain-model.md` §Derived names attention, round, waterfall, workflow position, progress, spend and utilisation. The prototype's runs index and history draw four more derivations it does not name: the explanation (the sentence `mill explain` prints), the outcome of an ended run, a node's lineage across generations, and a workflow version's funnel. The prototype implements them in `web/src/domain/explain.ts` and `web/src/domain/history.ts`; `mill/internal/cli/read.go` (`explain`, `waitingOn`) is the source of the sentence's five cases.

This node writes both into the repository so every later node in this epic cites a file. It edits `docs/core-principles.md`, `docs/domain-model.md`, `docs/architecture.md` and `docs/roadmap.md`, and nothing under `docs/adrs/` or `docs/paper-test/`.

## Deliverables

- `docs/core-principles.md`: a tenth principle, **Live first**. The claim: every screen reflects the services' current state without a reload; a change in either service reaches every open page through the watch streams (or the poll behind the same hook until a stream exists); the moment a watch goes stale is shown, and a fact the console stopped watching is never shown as current. "Says no to": a refresh button or a pull-to-refresh; a page that fetches once on mount; a chart or a count that is a snapshot of when the page opened; a stale indicator that is not shown; a poll owned by a screen rather than by the service module.
- `docs/domain-model.md` §Derived gains four sections, each naming its inputs:
  - **Explanation**: for a run, the sentence "waiting on …" with mill's five cases (waiting → a person to answer gate X; parked → a person to answer park gate X; selecting → a workflow to be selected; running with the current step's latest attempt running → step S to produce E evidence; running otherwise → a worker to claim the node and resume at step S), plus the console's two: failed at the highest generation on an open node → a person to rerun or abandon it; ended otherwise → nothing. Inputs: `Run.status`, `RunSummary.current_step`, the workflow step's `evidence` and `retries`, the latest attempt's `status`, the gate node's `reference` and `title` from dagger's `GetNode`. The **need** a run sorts by: person, stalled, moving, ended, in that order, oldest first within each.
  - **Outcome**: for an ended run, the step it stopped at and the attempts it used (failed, abandoned), or the rounds it took (done). Inputs: step runs ordered by `started_at`, §Round.
  - **Lineage**: for a node, its runs by `generation` ascending; delivered when the latest is done; time and tokens summed across every generation, because a rerun's cost is the node's.
  - **Funnel**: for a workflow version over a window, per step: runs that reached it, died at it (their last step run is this step and the run failed or was abandoned), retried it (more than one attempt), and rounds its verdicts opened; from `Cost`'s per-step counts (filed in mill), never from `Inspect` per run.
- `docs/domain-model.md` §Worker: a lane holds the runs whose `worker_ref` is this worker's and whose status is running or selecting; a waiting or parked run has released its lease and is in no lane; an idle worker cannot be shown until mill serves a worker fact.
- `docs/domain-model.md` §Addresses: `/runs` carries `?need=person` beside the reserved filters; `/runs/history` and `/workflows` rows as the prototype added them (check they are present and correct: `?since=&day=&group=day|node&limit=` and `?since=`); `?unit=usd|tokens` on the four floor addresses.
- `docs/domain-model.md` §Sources: the four filed mill facts named with what each carries: `WatchRuns` (cursor, bounded replay), `ListRuns` (filters, window, keyset), `Cost` by day with per-step outcome counts, `ModelTotals.usd`.
- `docs/architecture.md` §Streams and invalidation: `WatchRuns` invalidates run, runs list, history, worker, workflow and inbox; the runs index, history, workflows and workers pages are listed as readers.
- `docs/roadmap.md` M1: the runs index sentence names the four floor pages and says they are live from the first poll.

## Acceptance criteria

- [ ] `grep -c "^## " docs/core-principles.md` prints 10 and the tenth section's "Says no to" line contains "refresh".
- [ ] `grep -n "^### Explanation\|^### Outcome\|^### Lineage\|^### Funnel" docs/domain-model.md` prints four lines under §Derived, and each section names its inputs by proto field name.
- [ ] The Explanation section's five mill cases match `mill/internal/cli/read.go` `waitingOn` word for word at the pin `buf.gen.yaml` names.
- [ ] §Addresses lists `/runs` with `need`, `/runs/history`, `/workflows`, and `unit` on the floor addresses; `docs/architecture.md` §Streams and invalidation names history, workflow and worker among what a run event invalidates.
- [ ] No file under `docs/adrs/` or `docs/paper-test/` is changed (`git diff --stat` on those paths is empty).

## Notes

- The sentence's wording is mill's, and the console reproduces it so `mill explain` and the index agree. Do not improve the wording here; if it is wrong, it is wrong in mill first.
- Paragraphs in `docs/` are one line each (no hard wrap); match the file.
- `docs/domain-model.md` §Attention already states the failed-run rule (highest generation, node open). Cite it from Explanation rather than restating it.
