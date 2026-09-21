---
title: "Dollars beside tokens: the $ | tokens switch reads mill's figure"
kind: task
priority: p2
parent: epic
blocked_by:
- runs-index
- "mill#usage-dollars"
labels:
- cost
- runs-index
number: 17
---

## Context

`docs/domain-model.md` §Usage and cost ("dollars are computed by the service that holds the tokens, from its rate table, and the console shows the figure it is handed"; "the console is not whoever"), §Addresses (`?unit=usd|tokens`); `docs/core-principles.md` §3 (no client-side rate table), §5 (time, tokens and dollars beside each other). Mill now carries `usd` on every `ModelTotals` (`mill#usage-dollars`) on `Status`, `Inspect`, `ListRuns` and `Cost`. The prototype's switch at `web/src/components/ui/unit.tsx` and the `useUnit()` context are in place from the index node with tokens only.

## Deliverables

- `web/src/components/ui/unit.tsx`: the `$` option enabled; `useUnit().of(totals)` returns `fmtUsd(sumUsd(totals))` under `usd` and a dash with the title "no dollar figure on this total" when `sumUsd` is undefined.
- Every cost figure on `/runs`, `/runs/history`, `/workflows`, `/workers`, the step popover, and the run page header and step cards reads the unit: the day strip's per-day labels, the group totals, each row, the lineage totals, the funnel's bars and the versions table.
- The run page and step page read `?unit=` too, so a link from the index keeps the unit; the switch renders in the run header.
- `web/src/domain/cost.ts` tests: `sumUsd` over totals with and without `usd`; `fmtUsd` at 0.004, 0.37, 12.5, 130.

## Acceptance criteria

- [ ] With `?unit=usd`, every figure on the four floor pages and the run page is a dollar amount, and the sum shown for the scripted run equals `mill cost --since <window>`'s figure for its node to the cent.
- [ ] With `?unit=usd` on a total that carries no `usd`, the figure is a dash and its title says so; nothing computes a price.
- [ ] `grep -rn "per_million\|rate\b" web/src --include=*.ts --include=*.tsx` matches nothing outside `web/src/gen`.
- [ ] The unit survives navigation from the index to a run and to a step, and a shared link with `?unit=usd` opens in dollars.

## Notes

- Tokens stay the default until dollars are on the wire for every surface the floor reads; the switch's default is a one-line constant.
- Cache-read tokens are shown beside the in+out figure on the run header today; under `usd` the single figure already includes them, so the beside-figure is hidden, not converted.
