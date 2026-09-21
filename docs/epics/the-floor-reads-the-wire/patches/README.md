# The floor reads the wire, live

The decomposition of [../../the-floor-reads-the-wire.md](../../the-floor-reads-the-wire.md). Thirteen nodes across two dagger projects, with edges into a third (`stead`): nine in `steading` (one a grouping node), four in `mill`. Frontmatter is the op, the body is the work order. **Applied 2026-09-21**: `steading#12`–`#20` and `mill#23`–`#26`, as two patches (one per project, since a patch names one project) with the mill numbers resolved into the steading files first; each file carries its `number`.

Agents receive a node body and nothing else, so each body restates what its reader needs and cites files in the repositories — `docs/`, mill's `docs/ledger.md`, the protos — never the epic document.

## Before applying

- **Commit the prototype first.** The four floor pages, the derivations and the fixtures this decomposition names are uncommitted in `web/` on top of `5429a3d`, alongside the two rows the prototype added to `docs/domain-model.md` §Addresses. The nodes cite those paths; an agent dispatched before they are on `main` finds a different tree.
- **The first epic's nodes are the ground.** `steading#4` (generated clients), `#5` (derivations), `#6` (browser suite), `#7` (mill service module and the watch hook), `#8` (run page) are referenced by number; the import resolves them to the filed nodes. `runs-index` is blocked on `#8` because that node deletes `web/src/fake/run.ts`, which the fleet fixture builds on, and because the step popover links to the step page it builds. `#8`'s body says the index "lists `Status`'s runs with the title Live runs"; `runs-index` supersedes that sentence, and a comment on `#8` saying so is worth leaving when this is applied.
- **`stead#1` (a browser in the machine) blocks every screen node**: `runs-index`, `runs-history`, `workflows`, `workers`. Same rule as the first epic.
- **Four mill nodes**, none filed today. `watch-runs` amends `mill/docs/ledger.md` §events, which currently says nothing subscribes to the table; `list-runs` and `usage-dollars` both change `RunSummary`/`ModelTotals` and are sequenced only by the graph, not by file conflict, so file both and let mill's worker take them in either order. `usage-dollars` adds a config key and a packaged file; its author should be mill's owner if they want it.
- **One node edits `docs/`:** `live-first` (core principles, domain model, architecture, roadmap). No node touches `docs/adrs/`; `domain-index` extends `docs/paper-test/workload.json` and `derive.py`, which `AGENTS.md` allows.
- **`docs/domain-model.md` §Addresses already has** the `/runs/history` and `/workflows` rows from the prototype; `live-first` checks them rather than adding them twice.

## The shape

```
live-first ─────┬── domain-index ──┬── runs-index ──┬── runs-history ◄── mill#list-runs
#4, #5 ─────────┘                  │                ├── workers
#7, #8, #6, stead#1 ───────────────┘                └── unit-switch ◄── mill#usage-dollars
live-first, #7, stead#1 ── workflows ◄── mill#cost-buckets
#7 ── watch-runs ◄── mill#watch-runs
```

All eight `steading` nodes other than `epic` have `parent: epic`, so the grouping node closes when they do.

| Kind | Count |
|---|---|
| `create_node` in `steading` | 9 (`epic`, `live-first`, `domain-index`, `runs-index`, `runs-history`, `workflows`, `workers`, `watch-runs`, `unit-switch`) |
| `create_node` in `mill` | 4 (`watch-runs`, `list-runs`, `cost-buckets`, `usage-dollars`) |
| edges to nodes already filed | 11: `#4`, `#5` → `domain-index`; `#6`, `#7`, `#8`, `stead#1` → `runs-index`; `#7`, `stead#1` → `workflows`; `#7` → `watch-runs`; `stead#1` → `runs-history`, `workers` |

**Ready on the first day**: `live-first` in `steading`; all four mill nodes. Five nodes, and the mill ones are the long pole: `WatchRuns` is what makes "live" mean one event rather than one poll, and `ListRuns` is what history cannot exist without. Everything else waits on the first epic's clients, hook and run page, which is right: the floor stands on them.

`domain-index` becomes ready when `live-first`, `#4` and `#5` are done; `runs-index` when `domain-index`, `#6`, `#7`, `#8` and `stead#1` are; `runs-history` when `runs-index` and `mill#list-runs` are; `workflows` when `live-first`, `#7`, `mill#cost-buckets` and `stead#1` are; `watch-runs` when `#7` and `mill#watch-runs` are. The index does not wait for `WatchRuns`: it is live on the poll from its first day, and the swap is invisible to it.

## Sizing

One package or cluster each, under eight acceptance criteria and six scenarios. The largest are `runs-index`, which carries the feed, the table, the filters, the strip, the popover and the deletion of two fixtures; and `mill#watch-runs`, which decides whether the events table becomes a change stream or gains an outbox. `live-first` is a documents node and the one that must land first, because every screen node cites the principle and the four derivation sections it writes. `watch-runs` (steading) is small by design: one file, its test, and the footer.

Session cost: none of these nodes spends tokens in the work itself; the screen nodes run against the scripted harness (`mill#21`).

## What this proves when it lands

The vision's "an operator opens one page and sees the factory", for the floor: `/runs` says which runs need a person, which are stalled and which are moving, with the sentence `mill explain` would print beside each, and a run that reaches a gate moves groups on screen while the operator watches; `/runs/history` says what ended this week and how each node went across reruns, in pages; `/workflows` shows a regressed version as the one whose funnel dies at review-plan; `/workers` shows what each worker holds and nothing it does not; and every figure flips between mill's dollars and its tokens. No page has a refresh control, and the principle that says so is in `docs/core-principles.md` for the next screen.
