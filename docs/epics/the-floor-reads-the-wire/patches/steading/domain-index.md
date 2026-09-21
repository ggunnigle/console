---
title: "The floor's derivations over generated types: explanation, need, outcome, lineage"
kind: task
priority: p1
parent: epic
blocked_by:
- live-first
- "#4"
- "#5"
labels:
- domain
- vitest
number: 14
---

## Context

`docs/domain-model.md` §Explanation, §Outcome, §Lineage (written by the live-first node) and §Attention; `docs/paper-test/README.md`; `docs/core-principles.md` §3 (types are generated, nothing restated) and §6. `web/src/domain/rounds.ts` already holds round, position and waterfall over generated types and passes the paper test (`steading#5`). The prototype's `web/src/domain/explain.ts` and `web/src/domain/history.ts` hold the four derivations this node keeps, but over the fake `Run` type and with the funnel computed from step runs, which the domain model now says comes from `Cost`.

`AGENTS.md` allows `docs/paper-test/` to be extended with new workload shapes; the derivations are checked against it.

## Deliverables

- `web/src/domain/explain.ts`: `explain(summary: RunSummary, workflow: Workflow, steps: StepRunDetail[], gate?: Node, superseded: boolean): Explanation` returning the current step, its latest attempt, attempts used, the gate, the parked reason, the sentence, and the need. The five mill cases and the two console cases exactly as §Explanation gives them. `needOrder` and `needLabel` exported.
- `web/src/domain/history.ts`: `outcome(run, steps)`, `byDay(runs)`, `byNode(runs)` (lineage with `delivered`, `wallMs`, tokens and dollars summed across generations). The funnel function is removed from the console; the workflows page reads `Cost`.
- `web/src/domain/cost.ts`: `sumTokens`, `sumUsd` (undefined when no row carries a figure), `fmtUsd`, over `ModelTotals[]`; `rounds.ts` keeps `sumTokens` or re-exports it.
- `docs/paper-test/workload.json` extended with: a waiting run on a titled gate, a parked run on retries, a selecting run, a running run whose latest attempt is aborted, a failed run at generation 1 with a done generation 2 on the same node, and an abandoned run; `derive.py` prints the sentence and the need for each run, and the lineage for the rerun node.
- `web/src/domain/explain.test.ts`, `history.test.ts`, `cost.test.ts`: Vitest over `workload.json`, asserting the sentence and need per run, the outcome per ended run, the lineage totals, and that `sumUsd` is undefined when no total carries `usd`.

## Acceptance criteria

- [ ] `pnpm test` passes and every run in `workload.json` has an asserted sentence and need; the seven cases in §Explanation each appear in at least one assertion.
- [ ] The failed generation 1 of the rerun node has need `ended` and the sentence names a later generation; the parked run has need `person` and its sentence names the park gate's reference.
- [ ] `python3 docs/paper-test/derive.py docs/paper-test/workload.json` prints the same sentence for each run as the Vitest assertions expect (checked by a spec that shells out, or by a fixture the two share).
- [ ] `grep -rn "fake/" web/src/domain` returns nothing; every parameter type is from `web/src/gen`.
- [ ] No function in `web/src/domain` imports from `web/src/services` or `web/src/routes`.

## Scenarios

```gherkin
Scenario: A rerun answers a failure
  Given node widgets#9 with run generation 1 failed at review and generation 2 done
  When explain runs over generation 1 with superseded true
  Then the need is ended and the sentence says a later generation answered it

Scenario: A worker lost the step
  Given a running run whose current step's latest attempt is aborted
  When explain runs
  Then the sentence is "a worker to claim the node and resume at step <name>" and the need is stalled
```

## Notes

- `RunSummary.current_step` is mill's derivation; use it rather than recomputing the first non-closed step, so the index and `mill status` agree.
- The gate's title is dagger's; `explain` takes it as an optional `Node` and prints the gate's id when dagger is unreachable, never an empty string.
- Whether the node is open is dagger's `Node.status`; the caller passes `superseded` computed from the runs it has and the node it read. `explain` does not fetch.
