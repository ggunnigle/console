---
title: The browser suite starts real services and a scripted run
kind: task
priority: p1
parent: epic
blocked_by:
- binary
- "mill#scripted-harness"
labels:
- e2e
- playwright
number: 6
---

## Context

`docs/adrs/006-real-services-under-every-test.md`, `docs/core-principles.md` §7, `docs/architecture.md` §Testing: the browser suite drives the real console against real `dg serve` and `mill serve` on a real PostgreSQL, seeded through the services' own APIs, with mill's scripted harness in place of a model. No wire is mocked and no response is a fixture. Every later screen node ships its scenarios as Playwright specs in `web/e2e`; this node is the setup they run in. Mill's scripted harness is `mill#scripted-harness` (the same patch).

## Deliverables

- `web/playwright.config.ts` and `web/e2e/global-setup.ts`: start PostgreSQL with podman on a free port, run `dg serve` and `mill serve` on unix sockets under a temp dir (binaries from `mise` pins, both repos' release artifacts or `go run` of pinned checkouts — pick one and record it in `README.md`), migrate both, create a dagger project through `dg`, push `scripted-feature` through `mill workflow push` with `MILL_ACCEPTANCE=1`, file a node, and start `cmd/steading` in local mode against the two sockets. `global-teardown.ts` stops everything and removes the directory. Parallel checkouts never share a database: the port and the directory are per run.
- A helper `web/e2e/lib/run.ts`: `startRun(nodeRef)` starts `mill work` (or `mill run`) for one node and returns the run id from `Status`; `advanceTo(runId, step)` waits until `Inspect` shows that step's attempt running or closed, by polling the socket, never the screen.
- One smoke spec: the console loads at the binary's address, `/config.json` says `local`, and `/runs` lists the scripted run.
- `make check` runs `pnpm exec playwright test` after the Go and Vitest suites; `make e2e` runs it alone. CI (GitHub Actions on this repository) runs `make check` with podman available.

## Acceptance criteria

- [ ] `make e2e` on a clean checkout with podman and mise installed passes the smoke spec and leaves no process, container or temp directory behind (`podman ps -a` and the temp dir are checked in teardown).
- [ ] Two `make e2e` invocations in parallel from two checkouts both pass.
- [ ] The scripted run reaches `done` inside the suite's timeout, and `startRun` returns within 10 s of the node being ready.
- [ ] No file under `web/e2e` contains a recorded response, a mocked fetch, or a `route()` interception; the one permitted mock is the watch hook's unit test under `web/src/services`, not here.
- [ ] CI is green on `main` with this node's smoke spec.

## Scenarios

```gherkin
Scenario: The suite proves the services, not a fake
  Given global setup has started PostgreSQL, dg serve, mill serve and the binary
  When the smoke spec requests /config.json and then /runs
  Then the document says local mode and the runs list names the node the setup filed, read from mill
```

## Notes

- `mill serve` and `mill work` are separate processes; the suite needs both (the store and a worker). The worker needs a checkout to work in: the setup creates a bare git repository and a project whose `vcs_url` points at it, as `mill/docs/runbook.md` §Without a forge describes.
- The dagger the console proxies to and the dagger the mill worker talks to must be the same `dg serve`; pass one socket to both.
- Do not start the services once for the whole machine and reuse them. Principle 7's last sentence is about exactly that.
