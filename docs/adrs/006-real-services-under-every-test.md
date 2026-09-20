---
status: accepted
date: 2026-09-13
---

# The browser suite drives real services with a scripted harness

## Context and Problem Statement

The console's correctness is whether its screens are true to two services. How is that tested, and how does it run in parallel checkouts without shared resources and without spending model tokens?

## Decision Drivers

- Dagger's and mill's own rule: nothing is faked; the interesting behaviour only exists in a real server
- Agents run this suite in parallel worktrees on one machine and may not share a database or a port
- Mill's real harness runs Claude sessions; a suite that did too would cost tokens per run and be nondeterministic
- Mill already has a scripted harness, `internal/harness/fake`, that replays a fixed sequence of events and a terminal record with no process or model

## Considered Options

1. Playwright global setup starts PostgreSQL through testcontainers and launches `dg serve` and `mill serve` on loopback with static identity, seeds through their APIs, and runs mill with the scripted harness; the console binary runs in local mode against their sockets
2. A mock service worker answering the console's requests from fixture files
3. The real services with the real Claude harness, against a shared development database

## Decision Outcome

Chosen option: **real services, scripted harness, per-run isolation**.

Global setup starts one PostgreSQL container, creates two databases with random names, and starts `dg serve` and `mill serve` on random loopback ports and per-run socket paths, both with a static identity resolver mapping the test principal to dagger's `user` and mill's `operator`. Seeding is through the domain's own verbs: `dg` patches build the graph, mill's `PutWorkflow` installs a workflow whose steps name the scripted harness, and a claim runs it. The console binary starts in local mode against the two sockets. Every test gets a fresh project and a fresh workflow; nothing is shared between tests or between checkouts except the podman socket.

The scripted harness must be selectable by name in a running `mill serve`, not only in mill's specs. That is a node in the mill epic, and it is what makes a run with real ledger rows, real evidence, and a real event record cost nothing.

### Consequences

- **Good**: A test that passes proves the console against the services' real behaviour, including the enum spellings, the paging, and the streams.
- **Good**: Parallel worktrees share nothing but podman.
- **Bad**: Setup is slow, on the order of the services' own suites. It runs once per Playwright invocation, not per test.
- **Bad**: The suite depends on the two service binaries. They are built from the pinned commits in `buf.gen.yaml`, so the versions under test are the versions the clients were generated from.
- **Neutral**: Unit tests of derivations use hand-written workloads and no services; they are the paper test kept alive.

## Rejected Options

### A mock service worker with fixtures

- **Good**: Fast, deterministic, no podman.
- **Bad**: Every fixture is a claim about a service that the service never checked. The prototype was exactly this, and it was not usable.

### Real harness, shared database

- **Good**: The truest possible test.
- **Bad**: Tokens per run, minutes per run, nondeterministic verdicts, and a database two checkouts would race on.

## More Information

The setup lives in `web/e2e/global-setup.ts` and the service launcher in `web/e2e/services.ts`. The mill node that makes the scripted harness selectable is `fake-harness` in the mill epic.
