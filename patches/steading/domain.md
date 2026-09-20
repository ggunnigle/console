---
title: The derivations over generated types, tested against the paper test
kind: task
priority: p1
parent: epic
blocked_by:
- gen-clients
labels:
- domain
- vitest
number: 5
---

## Context

`docs/domain-model.md` §Derived names what the console computes and never stores: attention, round, waterfall, workflow position, progress, spend. `docs/paper-test/README.md` holds the workload and the assertions the round and inbox derivations must satisfy, and `derive.py` is the reference implementation. `docs/adrs/005` puts them in `web/src/domain` as pure functions over generated types, unit-tested with Vitest. The prototype has `web/src/domain/rounds.ts` (rounds, position, tokens, formatting) and `folds.ts` over the fake types; `gen-clients` moved the imports to `web/src/gen`. This node makes them the console's, with the tests the architecture promises.

## Deliverables

- `web/src/domain/rounds.ts`: `rounds(run, steps)`, `position(workflow, steps)`, `waterfall(run, steps, now)` over `mill.v1.RunSummary`/`Run`, `Workflow` and `StepRunDetail`. `attention(nodes, runs, findings)` over `dagger.v1.Node` and `mill.v1.RunSummary` per §Attention, with its sort. `progress(nodes)` per §Progress with the partial flag.
- `web/src/domain/folds.ts`: `fold(records: Activity[])` unchanged in behaviour, over the generated `Activity`.
- `web/src/domain/*.test.ts`: the paper test's three checks as specs — the inbox holds `widgets#4` and `r-103` and nothing for `r-101`; `r-100` has two rounds with the stated cause and superseded set; `r-102` is one live round — loading `docs/paper-test/workload.json` and mapping it to generated messages in a test-only loader `web/src/domain/testdata/workload.ts`. Plus: three retries with no verdict are one round; a running step in a non-live round is flagged; `position` colours the live round and falls back for steps it has not reached; `fold` pairs a result with its call, nests by `parent_call_id`, coalesces deltas, and attaches output to an open check.
- `pnpm test` runs Vitest; `make check` runs it.

## Acceptance criteria

- [ ] `pnpm test` passes and the three paper-test assertions are each one spec named after its sentence in `docs/paper-test/README.md`.
- [ ] `python3 docs/paper-test/derive.py docs/paper-test/workload.json` and the Vitest output agree on rounds and inbox for every run in the workload (a spec compares the two textually or structurally).
- [ ] No function in `web/src/domain` imports from `web/src/services` or `web/src/routes`; `web/src/domain` imports only `web/src/gen`.
- [ ] Every derivation's signature takes the generated messages it needs and nothing else; no function takes a screen's props.

## Notes

- `docs/domain-model.md` says where it and a proto disagree the proto is right. `StepRunDetail.step_run` is the `StepRun`; `totals` are on the detail, not the step run. The paper test's flattened shape is the workload's, not the wire's; the loader is where the two meet.
- Keep `derive.py` untouched; it is the reference and AGENTS.md protects `docs/paper-test/` except to extend the workload.
