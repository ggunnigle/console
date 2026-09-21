---
title: "Dollars on every usage total, from the rate table mill applies"
kind: task
priority: p2
labels:
- store
- cost
- console
number: 25
---

## Context

`docs/ledger.md` §usage: "Counts, never currency … Cost is a rate table applied at query time." `mill cost` prints counts. The console (`steading`, `docs/domain-model.md` §Usage and cost) shows dollars only as the figure the service hands it and holds no rate table of its own; it shows tokens until the figure lands. The rate table exists nowhere in mill today either: this node adds it and applies it where the ledger says it is applied.

## Deliverables

- A rate table mill loads at start: `rates` in the worker's YAML config (`docs/architecture.md`: settings from flags, the file, or both), one entry per model with `input`, `output`, `cache_read`, `cache_write` in dollars per million tokens, and a packaged default under `/usr/share/mill/rates.yaml` for the models the packaged workflows name. A model with no rate yields no figure, never zero.
- `proto/mill/v1/mill.proto`: `ModelTotals` gains `double usd` and `bool priced` (false when the model had no rate), set wherever totals are summed for a response: `Status`, `Inspect` (per attempt, per session and gateway), `ListRuns`, `Cost` (every section). `RunSummary.totals` therefore carries it.
- `mill cost` and `mill status` print a `USD` column (`—` when unpriced); `mill inspect` per attempt. `docs/tools.md` documents the column and the file; `docs/ledger.md` §usage says where the table lives and that the ledger still stores counts only.
- Ginkgo specs: a total over two models prices each by its own rate; a model missing from the table gives `priced` false and `usd` 0; the packaged default parses.

## Acceptance criteria

- [ ] `buf lint` and `make lint-contract` pass; the fields are additive.
- [ ] With a rates file naming one model at known rates, `mill cost --since 1h` prints a USD figure equal to the hand computation for the seeded usage to the cent; for a model absent from the file it prints `—`.
- [ ] `grep -rn "usd\|rate" migrations/ internal/store/` shows no stored currency: the ledger keeps counts.
- [ ] `/usr/share/mill/rates.yaml` is in the package (`nfpm.yaml`) and is loaded when the config names no `rates`.

## Notes

- Dagger receives `ReportUsage` in counts and computes its own dollars from its own table (`steading`'s domain model files that against dagger separately). Do not post dollars to dagger.
- The gateway's rows (`gateway_totals`) are priced the same way and shown beside, never summed into the step's cost, as today.
