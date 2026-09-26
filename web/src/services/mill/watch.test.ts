import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import type { QueryKey } from "@tanstack/react-query";
import { RunEventSchema, WatchRunsResponseSchema, type WatchRunsResponse } from "@/gen/mill/v1/store_pb";
import { createMillWatch, type WatchState } from "./watch";
import { runKey, runsKey, inboxKey, homeKey, historyKey, listWorkflowsKey, costKey, endedRunsKey } from "./queries";

// The one mocked mill wire in the repo (see AGENTS.md): createMillWatch
// takes a client and a queryClient as plain arguments, so the state
// machine is exercised directly, with no real transport in the loop.

function response(cursor: string, event?: { runId: string; op: string; stepRunId?: string }): WatchRunsResponse {
  return create(WatchRunsResponseSchema, {
    cursor,
    event: event
      ? create(RunEventSchema, { runId: event.runId, op: event.op, stepRunId: event.stepRunId ?? "" })
      : undefined,
  });
}

interface Attempt {
  items: WatchRunsResponse[];
  // What the stream does once items runs out: stays open (the default,
  // like a real connection with nothing left to say), ends cleanly, or
  // throws. "then" rather than a plain union keeps call sites readable.
  then?: "end" | ConnectError;
}

function scriptedClient(attempts: Attempt[]) {
  const watchRuns = vi.fn();
  for (const attempt of attempts) {
    watchRuns.mockImplementationOnce((_req: unknown, options?: { signal?: AbortSignal }) => {
      return (async function* () {
        for (const item of attempt.items) yield item;
        if (attempt.then instanceof ConnectError) throw attempt.then;
        if (attempt.then === "end") return;
        await new Promise<never>((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => reject(new ConnectError("aborted", Code.Canceled)));
        });
      })();
    });
  }
  return { watchRuns };
}

describe("createMillWatch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds whenReady until the stream's first message", async () => {
    const client = scriptedClient([{ items: [response("c1")] }]);
    const queryClient = { invalidateQueries: vi.fn() };
    const engine = createMillWatch({ client, queryClient });
    const inspect = vi.fn();

    engine.start();
    void engine.whenReady().then(() => inspect());
    expect(inspect).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(0);

    expect(inspect).toHaveBeenCalledTimes(1);
    engine.stop();
  });

  it("invalidates exactly the keys the event names, one call per case", async () => {
    const cases: Array<[op: string, stepRunId: string, extra: QueryKey[]]> = [
      ["set_lease", "", []],
      ["start_step_run", "step-1", [["worker"]]],
      ["record_workspace", "", [["worker"]]],
      ["mark_waiting", "", [inboxKey(), homeKey()]],
      ["done", "", [inboxKey(), homeKey(), historyKey(), listWorkflowsKey(), costKey(), endedRunsKey()]],
    ];

    for (const [op, stepRunId, extra] of cases) {
      const client = scriptedClient([{ items: [response(""), response("c1", { runId: "run-1", op, stepRunId })] }]);
      const queryClient = { invalidateQueries: vi.fn() };
      const engine = createMillWatch({ client, queryClient });

      engine.start();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(0);

      const invalidated = queryClient.invalidateQueries.mock.calls.map(([arg]) => arg.queryKey);
      expect(invalidated).toEqual([runKey("run-1"), runsKey(), ...extra]);
      engine.stop();
    }
  });

  it("reconnects from the last cursor after a drop, staying stale until it succeeds", async () => {
    const client = scriptedClient([
      { items: [response("c1")], then: "end" },
      { items: [response("c1")] },
    ]);
    const queryClient = { invalidateQueries: vi.fn() };
    const engine = createMillWatch({ client, queryClient });
    const states: WatchState[] = [];
    engine.subscribe(() => states.push(engine.getState()));

    engine.start();
    await vi.advanceTimersByTimeAsync(1000);

    expect(states).toContainEqual({ ready: true, stale: true, resynced: false });
    expect(client.watchRuns).toHaveBeenCalledTimes(2);
    expect(client.watchRuns.mock.calls[1][0]).toEqual({ cursor: "c1" });
    expect(engine.getState()).toEqual({ ready: true, stale: false, resynced: false });
    engine.stop();
  });

  it("refetches everything and shows resynced once when the cursor has expired", async () => {
    const client = scriptedClient([
      { items: [response("c1")], then: new ConnectError("cursor expired", Code.FailedPrecondition) },
      { items: [response("c2")] },
    ]);
    const queryClient = { invalidateQueries: vi.fn() };
    const engine = createMillWatch({ client, queryClient });
    const states: WatchState[] = [];
    engine.subscribe(() => states.push(engine.getState()));

    engine.start();
    await vi.advanceTimersByTimeAsync(100);

    expect(states).toContainEqual({ ready: true, stale: false, resynced: true });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({});
    expect(client.watchRuns).toHaveBeenCalledTimes(2);
    expect(client.watchRuns.mock.calls[1][0]).toEqual({ cursor: "" });
    expect(engine.getState()).toEqual({ ready: true, stale: false, resynced: false });
    engine.stop();
  });

  it("stop() aborts the stream and makes no further calls", async () => {
    const client = scriptedClient([{ items: [response("c1")] }]);
    const queryClient = { invalidateQueries: vi.fn() };
    const engine = createMillWatch({ client, queryClient });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);

    const [, options] = client.watchRuns.mock.calls[0] as [unknown, { signal?: AbortSignal }];
    expect(options.signal?.aborted).toBe(false);

    engine.stop();
    expect(options.signal?.aborted).toBe(true);

    await vi.advanceTimersByTimeAsync(1000);
    expect(client.watchRuns).toHaveBeenCalledTimes(1);
  });
});
