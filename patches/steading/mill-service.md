---
title: "The mill service module: transport, client, watch hook, invalidation"
kind: task
priority: p1
parent: epic
blocked_by:
- gen-clients
- docs-amend
labels:
- services
- mill
number: 7
---

## Context

`docs/architecture.md` §Inside the bundle and §Streams and invalidation; `docs/adrs/004-server-state-is-the-services-streams.md`; `docs/core-principles.md` §1, §6. Server state is a TanStack Query cache invalidated by the service's stream, and the watch hook opens its subscription and takes its position before a screen's first fetch. Mill does not serve `WatchRuns` yet; the architecture says the hook "polls `Status` on an interval until mill serves the stream, behind the same hook". Every route reaches mill through this module and never constructs a client (§Inside the bundle: `routes → services → gen`).

The one mocked transport the principles allow is the unit test of this hook's state machine.

## Deliverables

- `web/src/services/config.ts`: reads `/config.json` once before the first render and exposes `mode` and `services`.
- `web/src/services/mill/transport.ts`: a Connect transport (JSON) at `services.mill`; `client.ts`: the `StoreService` client from `web/src/gen`; `queries.ts`: Connect-Query keys and options for `Status`, `Inspect`, `GetWorkflow`, `WhoAmI`, `Health`.
- `web/src/services/mill/watch.ts`: `useMillWatch()` mounted once in the root route. Its contract: on mount it takes a position (today: one `Status` tick completes; later: `WatchRuns`'s opening cursor) and resolves `ready`; until `ready`, `useRunQuery` and friends do not fetch. On each tick it diffs `Status`'s runs against the last by `id`, `status`, `updated_at` and the current step, and invalidates `run(id)`, `runs`, `worker(ref)`, `inbox`, `home` for what changed. A dropped or failed poll marks the position `stale`, shows it in the shell's status footer, and continues. The interval is one exported constant.
- `web/src/services/mill/watch.test.ts`: the state machine over a mocked transport — subscribe-before-fetch (a fetch requested before the first tick is deferred), a status change invalidates exactly the keys named, a failed tick marks stale and a later success clears it, unmount stops the timer.
- `web/src/services/dagger/{transport,client,queries}.ts`: the same shape for `GetNode`, `WhoAmI` (once filed), health. `WatchEvents` wiring is not this node; the queries exist so the run page can name a node.
- The shell footer (`web/src/components/shell/Sidebar.tsx`) shows each service's reachability from the module, not hard-coded dots.

## Acceptance criteria

- [ ] `pnpm test` runs `watch.test.ts` and it proves: no query fetches before the hook's first tick resolves; a run whose `status` changes between ticks invalidates `run(id)` and `runs` and nothing else; unmount clears the interval.
- [ ] `grep -rn "createClient\|createConnectTransport" web/src --include=*.ts --include=*.tsx` matches only under `web/src/services`.
- [ ] With `mill serve` stopped, the shell footer shows mill unreachable within two intervals and the page does not throw; with it back, the footer clears within two intervals.
- [ ] Swapping the poll for `WatchRuns` is confined to `watch.ts` (a comment at the top names the seam and what changes).

## Scenarios

```gherkin
Scenario: Subscribe before you fetch
  Given the root route mounts the watch hook
  When the run route's loader requests Inspect before the first Status tick has resolved
  Then the request is held until the tick resolves, and then sent
```

## Notes

- Connect-Query's `useQuery` wants the transport from context; provide it in the root route from `config.ts`, not from a module singleton, so the browser suite and the unit test can inject one.
- Do not cache across reloads (principle 1): TanStack Query in memory only, no persister.
- A mocked transport is allowed in `watch.test.ts` and nowhere else in the repository.
