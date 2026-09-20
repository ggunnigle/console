---
status: accepted
date: 2026-09-13
---

# Server state is a query cache invalidated by the services' streams

## Context and Problem Statement

The console shows facts from two services that change while it is open: an agent completes a node, a run moves to its next step, a gate is filed. How does the console keep a screen current, and what does it do between sending an action and seeing its effect?

## Decision Drivers

- Steading stores nothing (principle 1) and never fakes derived state (principle 6)
- Dagger already streams `WatchEvents` with a resumable cursor and a bounded replay window; mill will stream `WatchRuns` in the same shape and `StreamStepEvents` with a dense sequence
- Mill's roadmap defers streaming "until a consumer asks"; the console is that consumer
- A tab is suspended, a laptop sleeps, a tailnet reconnects; the console has to resume without lying

## Considered Options

1. A query cache (TanStack Query through Connect-Query) for every read, invalidated by events from the watch streams, with the streams opened before the first fetch
2. Polling every list on an interval
3. A normalized client store updated from the streams, with optimistic writes

## Decision Outcome

Chosen option: **query cache invalidated by streams, subscribed before reading**.

Every read is a query keyed by its request. For each service the console opens the watch stream first, takes the opening position, then fetches the queries a screen needs. An event names what changed, and the console invalidates the queries that read it: a node event invalidates that node, its project's lists, and the inbox; a run event invalidates that run, the runs list, the worker, and the inbox. Anything that changes during a fetch arrives as an event after the position the stream opened at, so nothing is lost. Fetch first and subscribe from now, and the gap between them is.

Step events are not cached. They are a stream with a dense sequence number, held in an append-only buffer per open step, replayed from the last sequence on reconnect.

A write is a mutation whose settled state is whatever the stream reports. The screen shows the request in flight until the event that reflects it arrives or the mutation errors. There is no optimistic update.

On a dropped stream the console reconnects from its last cursor with jittered backoff. If the service answers that the cursor expired, the console refetches everything visible and resubscribes from now; the screen says so.

### Consequences

- **Good**: No client-side truth. A reload rebuilds the same screen from the same services.
- **Good**: The same hook shape serves dagger and mill, and thicket later.
- **Bad**: Two long-lived streams per open tab. The services' keepalive positions bound the cost.
- **Bad**: A screen is briefly stale between an action and its event. That staleness is honest and is shown.
- **Neutral**: Mill's `WatchRuns` does not exist yet; until it lands the run queries poll on a short interval behind the same hook, and the hook's callers do not change.

## Rejected Options

### Polling only

- **Good**: Nothing new in mill.
- **Bad**: Either slow or expensive, and never both current and cheap. Dagger already streams; not using it would be a choice to be stale.

### A normalized store with optimistic writes

- **Good**: Instant feedback on every action.
- **Bad**: The store becomes a second model that can disagree with the services, and optimistic state is exactly the fake derived state principle 6 forbids: a card dragged to "ready" that dagger then refuses.

## More Information

Mill's `WatchRuns` and `StreamStepEvents` are filed in the mill epic. Related: [dagger's change stream](https://github.com/ivy/dagger/blob/main/docs/domain-model.md).
