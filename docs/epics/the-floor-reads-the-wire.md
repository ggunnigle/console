---
date: 2026-09-21
type: epic
status: filed
project: "[[steading]]"
tags: [steading, mill, runs-index, history, workflows, workers, live]
---

# The floor reads the wire, live

Mini-PRD. The runs index, its history, the workflows page and the workers page leave the prototype's fixtures and read mill and dagger through the service modules the first epic builds, and every one of them stays current without a reload: a poll behind the watch hook today, mill's `WatchRuns` the day it lands, with the swap confined to one file. The console gains its tenth principle, live first, and mill gains the four facts these screens need and cannot derive: a ledger change stream, a paged listing of ended runs, cost bucketed by day with per-step outcome counts, and dollars on every usage total from mill's own rate table. What that buys is the vision's "an operator opens one page and sees the factory": which runs need a person, which are moving, what ended this week and how, where a workflow's runs die, and what each worker holds, from a page that is never stale and never asks to be refreshed.

## Background

The prototype at `web/` (uncommitted on `main` after `5429a3d`) settled the floor's design over two review rounds: `/runs` is a feed of runs sorted by what each needs, with a table tab at the same facts; `/runs/history` is ended runs by day or by node with a day strip, a window and paging; `/workflows` is every workflow version the window's runs followed and a funnel of where they died; `/workers` is lanes of what each worker holds. Every row carries a strip of the workflow's steps that opens a hover card and links to the step, and a `$ | tokens` switch flips every figure. Five other variations were built and tossed after an independent review (rail, timeline, a worker grouping on the runs index, and a switcher that mixed live and ended runs at one address), for reasons recorded under [[#Design choices]].

All of it renders from fixtures: `web/src/fake/fleet.ts` (nine live runs), `web/src/fake/history.ts` (a generated fortnight of ended runs), `web/src/fake/synth.ts` (a rate table standing in for mill's). The domain functions it draws are `web/src/domain/explain.ts` (mill's "waiting on" sentence, reproduced from `mill/internal/cli/read.go` `waitingOn`) and `web/src/domain/history.ts` (outcome, day, lineage, funnel). None of these is in `docs/domain-model.md` §Derived yet, and `web/src/domain/rounds.ts` is the only derivation the paper test covers.

On the wire (`mill/proto/mill/v1/store.proto` at the pin the first epic takes): `Status` lists runs by state, non-terminal by default, with `RunSummary`'s derived `current_step`, `current_attempt`, `totals`, `leases` and `workspace`. `Inspect` gives one run whole. `ListWorkflows` and `GetWorkflow` exist. `Cost` rolls a window up by run, workflow, step and model with no time axis and no outcome counts. `ModelTotals` carries counts and never currency (`mill/docs/ledger.md` §usage: "Cost is a rate table applied at query time"). There is no `ListRuns`, no `WatchRuns`, no bucket by day. Mill's `docs/ledger.md` §events says the audit table "is not a change stream for consumers; nothing subscribes to it", and mill's roadmap defers `WatchRuns` "until a consumer asks" (`mill/docs/roadmap.md` O5). This repository's `docs/domain-model.md` §Sources names all four as filed against mill; none has a node in the `mill` project (`node_list` on 2026-09-21: `mill#1`–`#22`, none of them).

The first epic (`docs/epics/the-run-on-the-wire.md`, `steading#1`–`#11`, `mill#21`) builds what these screens stand on: generated clients (`#4`), the service modules with the watch hook that polls `Status` (`#7`), the derivations tested against the paper test (`#5`), the browser suite on the scripted harness (`#6`, `mill#21`), and the run page (`#8`), whose body says "`runs.index.tsx` lists `Status`'s runs with the title Live runs until `ListRuns` exists". This epic supersedes that sentence: the index is its own node here.

`docs/core-principles.md` has nine principles. ADR-004 (`docs/adrs/004-server-state-is-the-services-streams.md`) decides the mechanism, a query cache invalidated by the services' streams, subscribed before the first fetch. No principle says the outcome: that a screen is never stale and never offers a refresh. Without the filter, the cheapest reading of ADR-004 is "poll the lists that matter", and the funnel, the day strip and the worker lanes are exactly the screens a builder would leave static.

**Why now.** The first epic's `mill-service` node is being built with a poll behind the hook and a comment naming the seam. If `WatchRuns` is filed now, the seam is designed with its consumer in the room and the swap is one node; filed later, the hook grows a second shape. And the index is the page a coworker is sent: every week it stays on fixtures is a week the floor's design is judged on runs nobody watched.

## Goals

1. **The floor is the wire's.** The runs index, history, workflows and workers pages contain no fixture and no hand-written type; `web/src/fake` is gone from the bundle.
2. **Nothing on the floor is ever stale.** A run that changes state in mill is reflected on every open page within one poll interval today and one event once `WatchRuns` lands, with no reload, no refresh control, and no page that shows a fact it stopped watching.
3. **The index answers what needs me and what the factory is doing** in the same order the inbox uses, with the sentence `mill explain` would print beside every run.
4. **History answers what happened this week and how each node went**, across reruns, from a page that pages as the service does.
5. **A workflow regression is visible as one version's funnel**, and dollars sit beside tokens everywhere a cost is shown, from mill's rate table and never the console's.
6. **The browser suite proves each screen against real services** on the scripted harness, and the derivations pass the paper test.

## Non-goals

- **The inbox.** It is the attention derivation's own screen with the gate verb, and `docs/roadmap.md` M1 orders it with the run page. The index's "needs a person" is the same derivation without the verbs; the inbox is its own decomposition on this epic's derivations.
- **Home and the project pages.** They read `Cost` buckets and `ListRuns` too, but they are M1's board and M2's burndown, and the utilisation figures in `docs/domain-model.md` §Utilisation wait for both mill nodes here to land.
- **A worker fact from mill.** `docs/domain-model.md` §Worker says a worker is not an entity: nothing is known about one beyond what it wrote on runs. So the workers page cannot show an idle worker, and this epic does not file one. `mill#5` reports a worker's projects and labels through its worker-side `Probe`, which is not the store and not reachable from the console. When a roster is wanted, it is a mill fact and its own filing.
- **Tailnet mode, the assistant, retention and seal.** As the first epic: unchanged here.
- **A timeline of runs.** Built and tossed: one parked run three hours old flattens every other bar, and the waterfall on the run page is the timeline that matters. It has no home in this epic and no Later entry, deliberately.

## Requirements

### The principle
- **R1** `docs/core-principles.md` has a tenth principle, live first: every screen reflects the services' current state without a reload, offers no refresh control, and shows the moment its watch went stale rather than a fact it stopped watching. It names what it says no to.

### Addresses and state
- **R2** `/runs`, `/runs/history`, `/workflows`, `/workers` and `/workers/{worker_ref}` exist as `docs/domain-model.md` §Addresses gives them, and everything a screen shows is in its URL: the feed or table choice, the filters `project`, `status`, `worker`, `node`, the derived `need`, the history's `since`, `day`, `group`, `limit`, and the cost `unit`. No screen falls back to a selection the URL does not name.

### The index
- **R3** Every run on the index carries the sentence `mill explain` prints for it, derived from `Run.status`, the current step's latest attempt, the workflow step's evidence kind, and the gate's title from dagger, and sorts into needs a person, stalled, moving, ended, oldest first within each.
- **R4** The feed and the table read one derivation and one sort; the table is a density choice and shares the feed's filters.
- **R5** A failed run needs a person only when it is the highest generation for its node and the node is open (`docs/domain-model.md` §Attention); otherwise it is ended, and the sentence says a later generation answered it.
- **R6** Each run's step strip opens a hover card with the step's definition, every attempt with its evidence and cost, and a link to the step page; clicking a cell opens the step's latest attempt.
- **R7** A run whose `Status` row changes is reflected on the index within one poll interval, and within one event once `WatchRuns` is served, with no navigation and no reload; the Playwright spec never calls `page.reload()`.

### History
- **R8** `/runs/history` reads `ListRuns` filtered to ended runs in a window, with the same reserved filters, ordered by `ended_at` descending, and pages by the service's keyset with the page held in the URL.
- **R9** The day strip counts done, failed and abandoned per day of the window and scrubs to one day; by day shows each run's outcome as the step it died at and its tries, or the rounds it took; by node shows each node's generations as a chain with time and cost summed across them.

### Workflows
- **R10** `/workflows` lists every workflow version the window's runs followed, from `ListWorkflows` with `all_versions`, with runs, delivered, median time and cost per run, and for each version a funnel: per step, how many runs reached it, died at it, retried it, and how many rounds its verdicts opened, from `Cost`'s per-step counts.

### Workers
- **R11** `/workers` shows one lane per `worker_ref` on a running or selecting run, holding those runs; a waiting or parked run is in no lane, because it has released its lease. `/workers/{worker_ref}` lists the runs and heartbeats carrying that ref and nothing else.

### Cost
- **R12** A `$ | tokens` switch, carried as `?unit=`, flips every cost figure on the floor between the dollars mill reports and tokens in and out; where a total carries no dollar figure the screen shows a dash and says tokens, never a computed price.

### Live
- **R13** The watch hook's `Status` poll is replaced by `WatchRuns` in `web/src/services/mill/watch.ts` and nowhere else; a run event invalidates the run, the runs list, the history, the worker and the workflow queries that read it; an expired cursor refetches everything visible and the shell says so.

### Mill
- **R14** Mill serves `WatchRuns` from a cursor with a bounded replay window; `ListRuns` with filters, a window and keyset paging; `Cost` bucketed by day and with per-step outcome counts; and a dollar figure on every `ModelTotals` from a rate table mill loads, on `Status`, `Inspect`, `ListRuns` and `Cost`.

### Testing
- **R15** Each screen has a Playwright spec against the scripted harness, and each derivation a Vitest spec against `docs/paper-test/workload.json`, extended with the shapes it needs.

## Design choices

**Live first is a principle, not a mechanism.** ADR-004 already chose streams over polling and a cache over a store. What it does not say is the filter: no refresh button, no page that goes stale silently, no chart that is a snapshot. The principle is written into `docs/core-principles.md` by this epic's first node so every later node cites a file. Rejected: leaving it to ADR-004. An ADR is read when its subject is in question; a principle is read when a screen is designed, and the funnel and the day strip are screens whose builder would not think to ask. Also rejected: a principle that names `WatchRuns`. Principles name outcomes; the ADR names the wire.

**Two addresses for live and ended runs.** `/runs` reads `Status` and sorts by need; `/runs/history` reads `ListRuns` and sorts by time. Rejected: one address with a switcher, which the prototype had. The source, the filter vocabulary and the time window all differ, the switcher grew to seven tabs, and a shared link to "history, failed, last week" carried a `show=` that meant nothing to the live view. What killed it: the "needs a person" chip counted the live pool while the history view showed ended runs, and the number disagreed with the page under it.

**The feed is the default; the table is a density.** The feed leads with the sentence and reads at a glance; the table is the same rows for a floor with fifty runs. Both are one derivation. Rejected: the table as default, which the reviewer proposed. It is the better instrument at scale and the worse first page for the coworker the vision names, and the density is one click. Also rejected: a rail with a detail panel. It duplicated the run header, fell back to the first run when the URL named none (principle 2), and the hover card does what it was for.

**The sentence is derived in the console, from the same inputs mill uses.** `mill explain` builds its "waiting on" from the run's status, the current step's latest attempt, the step's evidence kind and the gate's title; every input is on `Status`, the workflow and dagger's `GetNode`. Rejected: filing an `Explanation` message on `RunSummary`. It would be the one derived field the console did not compute, and it would need dagger's title inside mill's response. The risk is drift from `mill explain`; the guard is the paper test carrying mill's five cases.

**The funnel lives on the workflows page.** Its unit is the workflow version, and a regression shows as one version's funnel, not as any run's story. Rejected: on the runs index as a tab, where it was built. Grouped by workflow, not by run. Also rejected: computing the funnel in the console from `ListRuns` rows. Reached, died, retried and revises per step need every step run in the window, which is what `Cost` by step already walks in one pass; adding counts to that pass is one query, and the console asking for every run's attempts is fifty `Inspect` calls.

**Workers lanes hold what a worker holds.** A parked or waiting run has released its lease; showing it in a lane says the worker holds four runs when it is working one. Rejected: the prototype's first lanes, which listed every run by its last `worker_ref` and showed a hardcoded roster as idle. `Status` carries only the ref on runs, so an idle worker is a fact mill does not have, and the page says so rather than inventing a roster.

**Dollars are mill's, on the total.** A `usd` beside the counts on `ModelTotals`, priced by a rate table mill loads at query time, on every RPC that returns totals. The console sums and formats. Rejected: a rate table in the console (principle 3 and `docs/domain-model.md` §Usage: "the console is not whoever"). Also rejected: waiting for M2's cost work. The unit switch is one context and the field is one column; the burndown is what waits.

**The swap to `WatchRuns` is one node in one file.** The first epic's hook exposes `{ position, invalidate }` and names the seam; this epic's node replaces the poll with the stream and touches nothing that calls the hook. Rejected: building the index on a poll it owns. Then the swap touches every screen, which is the failure ADR-004 was written against.

## Spikes

None. What was read: the prototype's seven views in the browser at desktop and phone width, the independent review of them (rail, timeline and the mixed switcher tossed; the attention rule, the count, the empty sentence and the nested anchors fixed before this was drafted), `docs/*.md`, `docs/adrs/004`, `docs/epics/the-run-on-the-wire.md` and its filed nodes, `mill/proto/mill/v1/{store,mill}.proto`, `mill/docs/ledger.md` §events and §usage, `mill/docs/roadmap.md` O5, `mill/internal/cli/read.go` (`explain`, `waitingOn`, `renderStatus`, `runCost`), `dagger/proto/dagger/v1/service.proto` (`WatchEvents`, `GetNode`), and `mill#5`'s result.

## Acceptance criteria for the epic

- `docs/core-principles.md` has ten principles, and the tenth's "says no to" names a refresh control.
- `grep -rn "fake/" web/src` returns nothing; `web/src/fake` does not exist.
- On a floor with the scripted run in flight, `/runs` shows it under moving with the sentence "step implement to produce artifact evidence"; when the worker moves it to a gate, the row moves to needs a person and names the gate, with no reload.
- `/runs/history?since=7&status=failed` lists the failed runs of the last week newest first with the step each died at; `?group=node` shows a node rerun after a failure as `g1 failed → g2 done` with one total for both.
- `/workflows` shows the scripted workflow's version with a funnel whose "died" column names the step the scripted failure lands on.
- `/workers` shows the scripted worker's lane holding its run and no lane for a worker mill has not heard from.
- With `?unit=usd`, every cost on the four pages shows a dollar figure that equals mill's `cost` output for the same window, and `grep -rn "per_million\|rate" web/src` names no table.
- `make check` runs the four pages' Playwright specs and the derivations' Vitest specs, and CI is green.

## Open questions

- **Whether `WatchRuns` reads the events table or its own outbox.** `mill/docs/ledger.md` says the events table is not a change stream and is not partitioned. Settled by the mill node: it either amends that sentence and adds a cursor index, or writes an outbox; the console's contract is the same either way.
- **The keyset for `ListRuns`.** `ended_at` is not unique; the cursor is `(ended_at, id)`. Settled by the mill node's proto.
- **Whether `need` is a filter the domain model reserves.** It is derived, not a status, so it is not a `status` value. Settled by the first node writing it into §Addresses, where the prototype already put it.

## Later

- **The inbox** on this epic's attention derivation, with the gate verb.
- **Home** on `Cost` by day and `ListRuns`, the utilisation figures.
- **A worker roster** from mill, so a lane can be idle.
- **The burndown** on dagger's `SpendSeries` beside mill's buckets, M2.
- **History by hour** once `ListRuns` pages, if anyone asks for the timeline back.

## Work orders

Decomposed as thirteen ops, nine in `steading` (one a grouping node) and four in `mill`, under `docs/epics/the-floor-reads-the-wire/patches/`, applied 2026-09-21 as `steading#12`–`#20` and `mill#23`–`#26`. The README there has the shape and the sizing.

## Provenance

Drafted 2026-09-21 from the prototype (`web/` uncommitted on `5429a3d`), its review, `docs/` in this repository, the first epic and its nodes, and mill's protos, ledger and roadmap. The conversation weighed a single runs address with a switcher, the table as the default, a rail, a timeline, a worker grouping on the index, the funnel on the index, an `Explanation` field on the wire, a console rate table, and building the index on its own poll, and rejected each for the reasons under [[#Design choices]].
