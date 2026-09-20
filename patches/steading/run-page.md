---
title: The run page reads Inspect and advances without a reload
kind: task
priority: p1
parent: epic
blocked_by:
- mill-service
- domain
- e2e-harness
- "stead#1"
labels:
- run-page
- playwright
number: 8
---

## Context

`docs/vision.md` §The end state ("a run page tells the story of one node's delivery as rounds"), `docs/domain-model.md` §Run, §Step run, §Evidence, §Round, §Workflow position, §Waterfall, §Addresses; `docs/core-principles.md` §2 (state is the URL), §5 (show the loop), §6 (derived state is shown, never faked). The prototype at `web/src/routes/runs.$id*.tsx` and `web/src/components/run/*` draws three views — rounds, grid, waterfall — a stepper and a header from `web/src/fake/run.ts`. This node points them at the wire: `Inspect` for the run, its workflow and its attempts; dagger's `GetNode` for the node's title; the watch hook for change. The fake run is deleted.

The session working this node has a browser: `stead#1` puts Playwright's MCP server in the machine (`mill#19` mounts it for every skill step). Look at the page you build at the binary's address before closing an acceptance criterion; the Playwright specs are the proof, the browser is how you find what they miss.

The screen renders with mill alone: when dagger is unreachable the header shows the node reference and says dagger could not be reached, and everything else works (`docs/roadmap.md` "Degraded state").

## Deliverables

- `web/src/routes/runs.$id.tsx`: loader declares `Inspect(id)` and `GetNode(node_ref)` through the service modules; `?view=rounds|grid|waterfall` as today. `runs.$id.index.tsx` and the three views take `InspectResponse` and the derivations from `web/src/domain`. `web/src/routes/runs.index.tsx` lists `Status`'s runs with the title "Live runs" until `ListRuns` exists.
- `web/src/components/run/*`: props are generated messages or derivation outputs; `RunHeader` reads title from `GetNode` and degrades; evidence chips link to `vcs_url` from dagger's project (or the run's branch when dagger is down); the gate chip links to `gate_node_id`'s node page.
- Tokens are labelled tokens; no dollars, no rate (`docs/domain-model.md` §Usage and cost).
- `web/src/fake/run.ts` deleted; `web/src/fake/activity.ts` stays until `step-page`.
- `web/e2e/run-page.spec.ts` against the scripted run.

## Acceptance criteria

- [ ] On the scripted run at `/runs/<id>`, the rounds view shows round 1 with `review/1`'s revise verdict and its two blocking findings as the cause of round 2, and superseded attempts struck; `?view=grid` shows the revise row; `?view=waterfall` shows one bar per attempt.
- [ ] While the run advances, the stepper's running pill moves to the next step within two poll intervals with no reload and no navigation (Playwright asserts on the pill without calling `page.reload()`).
- [ ] With `dg serve` stopped, the page renders the run with `node_ref` in place of a title and a line naming dagger as unreachable; with it back, the title appears within two intervals.
- [ ] Every link out resolves: node ref to `/projects/{slug}/nodes/{number}`, commit to the project's `vcs_url`, worker to `/workers/{ref}`, step card to `/runs/{id}/steps/{step_run_id}`.
- [ ] `grep -rn "fake/run" web/src` returns nothing.
- [ ] The phone layout (below `md`) still passes: the stepper is a status line that expands on tap, the header stacks, the rails are sheets.

## Scenarios

```gherkin
Scenario: A run advances on screen
  Given the scripted run on its implement step and the run page open
  When implement closes and simplify starts on the worker
  Then the stepper shows simplify running and the rounds view shows a new card, with no reload

Scenario: One service down
  Given dg serve stopped
  When the run page loads
  Then the run's rounds render and the header says dagger is unreachable
```

## Notes

- `InspectResponse.summary` is a `RunSummary`, not a `Run`; the step list is `StepRunDetail[]` with `step_run`, `evidence`, `session`, `totals`. The prototype's flattened `Run.step_runs` was the fake's; do not rebuild it, pass the response and the derivations.
- `Status` polling means a change lands within the interval, not instantly; the spec waits with `expect.poll`, never `waitForTimeout`.
- No optimistic state anywhere on this page; it is read-only until `run-verbs`.
