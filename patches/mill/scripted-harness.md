---
title: A scripted harness reachable from mill serve, for a run that costs no tokens
kind: task
priority: p1
labels:
- harness
- tests
number: 21
---

## Context

The console's browser suite (`steading`, ADR-006: real services under every test) needs `mill serve` to work a run end to end — every step, evidence, sessions, the activity record — without a model. Today `internal/harness/fake` is a scripted `harness.Harness` that replays events and a terminal, but it is registered only inside Go specs; and `mill run --skill-override` (`docs/runbook.md` §The scripted implementer) swaps a skill's prompt and still drives the real `claude` harness, which costs tokens and is not deterministic. `steading`'s roadmap M0 counts "a run for no tokens with its scripted harness" as a precondition filed against mill; this is that node.

## Deliverables

- A harness name (`scripted`) registered in the worker's harness table when `MILL_ACCEPTANCE` is set, and refused at workflow load otherwise with a message naming the variable. Its options document (the step's `harness.scripted` block) names a script file relative to the workflow directory: a JSON or YAML list of turns, each the events to emit (`text`, `tool_call`, `tool_result`, `usage`, `heartbeat`) and the terminal (final message, exit, structured output). One file per session name, so `implement` and `review` differ.
- A workflow under `tests/acceptance/testdata/workflows/scripted-feature/` mirroring `workflows/feature` step for step with `harness.scripted` on every skill step and scripts that produce the shapes the console draws: a review verdict of `revise` with two blocking findings on the first pass, `approve` on the second; a `clean-tree` failure once; `commit` evidence from a real `git.commit` verb against the run's checkout.
- The scripted harness writes the activity record like any other (`internal/run`'s writer, `mill#13`): `attempt_started`, the prompt, its events, `usage`, `attempt_ended`.
- `docs/runbook.md` §The scripted implementer gains the harness beside `--skill-override`, and says which is for what: the override for a real model on a seeded prompt, the harness for no model at all.

## Acceptance criteria

- [ ] `MILL_ACCEPTANCE=1 mill run '#N'` on a node whose project default workflow is `scripted-feature` reaches `done` with no network access to a model endpoint (`ANTHROPIC_BASE_URL` pointed at a closed port) and every step closed on real evidence.
- [ ] The run's ledger has two rounds: `review` attempt 1 is `failed` with a `revise` verdict, `implement` attempt 2 has `feedback_from` set to it, and `clean-tree` has a failed attempt 1 and a closed attempt 2 in round 1.
- [ ] Without `MILL_ACCEPTANCE`, `mill workflow push` of `scripted-feature` is refused naming the variable.
- [ ] Each attempt's activity file (`mill#13`) has the scripted events in order with `turn` assigned.
- [ ] Two runs of the same script produce ledgers that differ only in ids, timestamps and commit hashes.

## Scenarios

```gherkin
Scenario: A whole run for no tokens
  Given MILL_ACCEPTANCE=1 and the scripted-feature workflow pushed
  When mill work claims the node
  Then the run reaches done, and mill cost reports zero tokens for every step
```

## Notes

- `internal/harness/fake` is the implementation; this node gives it a name, an options schema, and a file to read. Do not write a second fake.
- The scripts must go through the real workspace verbs (`git.commit`, `forge.pr` against a local bare repository as the runbook's "Without a forge" describes) so evidence is real; a script that fakes a commit hash produces a ledger `commit` evidence cannot verify.
- Blocks `steading`'s `e2e-harness`; the console's suite seeds a project, pushes this workflow, files a node, and starts `mill work` against it.
