import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { Client } from "@connectrpc/connect";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { StoreService } from "@/gen/mill/v1/store_pb";
import { RunStatus, type RunSummary } from "@/gen/mill/v1/mill_pb";
import { runKey, runsKey, workerKey, inboxKey, homeKey } from "./queries";

// docs/adrs/004: mill does not serve WatchRuns yet, so this polls Status on
// MILL_POLL_INTERVAL_MS and diffs the result to decide what to invalidate.
// When mill serves WatchRuns, only tick()'s body changes — consume the
// stream's run_id/step_run_id/op instead of diffing two Status responses —
// ready, stale, and the invalidation calls below stay the same, and so do
// useMillWatch's and whenReady()'s callers.

export const MILL_POLL_INTERVAL_MS = 3000;

// A run blocked on something a human or operator must act on.
export const ATTENTION = new Set([RunStatus.WAITING, RunStatus.PARKED, RunStatus.FAILED]);
// A run that will not change again.
export const TERMINAL = new Set([RunStatus.DONE, RunStatus.FAILED, RunStatus.ABANDONED]);

export interface WatchState {
  ready: boolean;
  stale: boolean;
}

export interface MillWatchEngine {
  start(): void;
  stop(): void;
  whenReady(): Promise<void>;
  getState(): WatchState;
  subscribe(listener: () => void): () => void;
}

interface CreateMillWatchOptions {
  client: Pick<Client<typeof StoreService>, "status">;
  queryClient: Pick<QueryClient, "invalidateQueries">;
  intervalMs?: number;
}

export function createMillWatch({
  client,
  queryClient,
  intervalMs = MILL_POLL_INTERVAL_MS,
}: CreateMillWatchOptions): MillWatchEngine {
  let state: WatchState = { ready: false, stale: false };
  let previous: RunSummary[] | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();
  const waiters: (() => void)[] = [];

  function setState(next: WatchState) {
    state = next;
    for (const listener of listeners) listener();
  }

  function invalidate(key: QueryKey) {
    void queryClient.invalidateQueries({ queryKey: key });
  }

  function diffAndInvalidate(prev: RunSummary[] | undefined, curr: RunSummary[]) {
    const prevById = new Map((prev ?? []).map((summary) => [summary.run!.id, summary]));
    const currById = new Map(curr.map((summary) => [summary.run!.id, summary]));

    let runsChanged = false;
    let homeChanged = false;
    let inboxChanged = false;
    const workersChanged = new Set<string>();

    for (const [id, now] of currById) {
      const was = prevById.get(id);
      if (!was) {
        runsChanged = true;
        homeChanged = true;
        if (ATTENTION.has(now.run!.status)) inboxChanged = true;
        continue;
      }

      const statusChanged = was.run!.status !== now.run!.status;
      const stepChanged = was.currentStep !== now.currentStep;
      const wasUpdatedAt = was.run!.updatedAt;
      const nowUpdatedAt = now.run!.updatedAt;
      const updatedAtChanged =
        wasUpdatedAt?.seconds !== nowUpdatedAt?.seconds || wasUpdatedAt?.nanos !== nowUpdatedAt?.nanos;
      if (!statusChanged && !stepChanged && !updatedAtChanged) continue;

      invalidate(runKey(id));
      runsChanged = true;
      if (stepChanged) workersChanged.add(now.run!.workerRef);

      const wasAttention = ATTENTION.has(was.run!.status);
      const nowAttention = ATTENTION.has(now.run!.status);
      if (wasAttention !== nowAttention) inboxChanged = true;

      const wasTerminal = TERMINAL.has(was.run!.status);
      const nowTerminal = TERMINAL.has(now.run!.status);
      if (wasTerminal !== nowTerminal) homeChanged = true;
    }

    for (const id of prevById.keys()) {
      if (!currById.has(id)) runsChanged = true;
    }

    if (runsChanged) invalidate(runsKey());
    if (homeChanged) invalidate(homeKey());
    if (inboxChanged) invalidate(inboxKey());
    for (const ref of workersChanged) invalidate(workerKey(ref));
  }

  async function tick() {
    try {
      const response = await client.status({});
      diffAndInvalidate(previous, response.runs);
      previous = response.runs;
      const wasReady = state.ready;
      if (!state.ready || state.stale) setState({ ready: true, stale: false });
      if (!wasReady) {
        for (const resolve of waiters.splice(0)) resolve();
      }
    } catch {
      if (!state.stale) setState({ ...state, stale: true });
    }
  }

  return {
    start() {
      if (timer !== undefined) return;
      void tick();
      timer = setInterval(() => void tick(), intervalMs);
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
    },
    whenReady() {
      if (state.ready) return Promise.resolve();
      return new Promise((resolve) => waiters.push(resolve));
    },
    getState() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// The one place a MillWatchEngine is mounted: useMillWatch owns it, starts
// it on mount and stops it on unmount. Every other consumer reads its state
// through MillWatchContext/useMillWatchState instead of calling this again
// — a second call would open a second poll of mill.
export function useMillWatch(
  client: Pick<Client<typeof StoreService>, "status">,
  queryClient: Pick<QueryClient, "invalidateQueries">,
): WatchState {
  const engineRef = useRef<MillWatchEngine | undefined>(undefined);
  if (!engineRef.current) {
    engineRef.current = createMillWatch({ client, queryClient });
  }
  const engine = engineRef.current;

  useEffect(() => {
    engine.start();
    return () => engine.stop();
  }, [engine]);

  return useSyncExternalStore(engine.subscribe, engine.getState);
}

export const MillWatchContext = createContext<WatchState>({ ready: false, stale: false });

export function useMillWatchState(): WatchState {
  return useContext(MillWatchContext);
}
