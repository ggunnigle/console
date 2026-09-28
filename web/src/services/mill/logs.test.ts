import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "@bufbuild/protobuf";
import { ActivitySchema, ActivitySource } from "@/gen/mill/v1/mill_pb";
import { LogsResponseSchema, type LogsResponse } from "@/gen/mill/v1/store_pb";
import { createStepActivity } from "./logs";

// The one mocked mill wire in this file (see AGENTS.md): createStepActivity
// takes a client as a plain argument, so the state machine is exercised
// directly, with no real transport and no React in the loop — the same
// approach watch.test.ts takes for createMillWatch.

function activity(seq: number, opts: Partial<{ stepRunId: string; bytes: bigint; truncated: boolean }> = {}): LogsResponse {
  return create(LogsResponseSchema, {
    frame: {
      case: "activity",
      value: create(ActivitySchema, {
        stepRunId: opts.stepRunId ?? "sr-1",
        seq: BigInt(seq),
        source: ActivitySource.HARNESS,
        bytes: opts.bytes ?? 0n,
        truncated: opts.truncated ?? false,
        body: { case: "text", value: { blockId: "b1", text: `record ${seq}`, delta: false, final: true } },
      }),
    },
  });
}

interface Attempt {
  items: LogsResponse[];
  then?: "end" | Error;
}

function scriptedClient(attempts: Attempt[], oneShot: (req: unknown) => LogsResponse[] = () => []) {
  const logs = vi.fn();
  for (const attempt of attempts) {
    logs.mockImplementationOnce((_req: unknown, options?: { signal?: AbortSignal }) => {
      return (async function* () {
        for (const item of attempt.items) yield item;
        if (attempt.then instanceof Error) throw attempt.then;
        if (attempt.then === "end") return;
        await new Promise<never>((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      })();
    });
  }
  // Any call beyond the scripted follow attempts is a one-shot loadEarlier/
  // expand call: answered from oneShot, then the stream ends.
  logs.mockImplementation((req: unknown) => {
    return (async function* () {
      for (const item of oneShot(req)) yield item;
    })();
  });
  return { logs };
}

describe("createStepActivity", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens on tail+follow and appends frames in order", async () => {
    const client = scriptedClient([{ items: [activity(1), activity(2)] }]);
    const engine = createStepActivity({ client, id: "run-1", step: "implement", attempt: 1n });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(client.logs.mock.calls[0][0]).toEqual({ id: "run-1", step: "implement", attempt: 1n, tail: 200n, follow: true });
    expect(engine.getState().records.map((r) => r.seq)).toEqual([1n, 2n]);
    expect(engine.getState().status).toBe("live");
    // Optimistic default: the tail+follow stream has no frame marking where
    // the tail ends, so there is nothing to disprove "more before" yet.
    expect(engine.getState().hasEarlier).toBe(true);
    engine.stop();
  });

  it("ends the stream when the attempt ends, and does not reopen it", async () => {
    const client = scriptedClient([{ items: [activity(1), activity(2)], then: "end" }]);
    const engine = createStepActivity({ client, id: "run-1", step: "implement", attempt: 1n });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(engine.getState().status).toBe("ended");
    expect(client.logs).toHaveBeenCalledTimes(1);

    // No reconnect even after backoff's own timers would have fired.
    await vi.advanceTimersByTimeAsync(20000);
    expect(client.logs).toHaveBeenCalledTimes(1);
    engine.stop();
  });

  it("reconnects from the last seq after a drop, with no tail", async () => {
    const client = scriptedClient([
      { items: [activity(1), activity(2)], then: new Error("dropped") },
      { items: [activity(3)] },
    ]);
    const engine = createStepActivity({ client, id: "run-1", step: "implement", attempt: 1n });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.getState().status).toBe("reconnecting");

    await vi.advanceTimersByTimeAsync(1000);

    expect(client.logs).toHaveBeenCalledTimes(2);
    expect(client.logs.mock.calls[1][0]).toEqual({
      id: "run-1",
      step: "implement",
      attempt: 1n,
      follow: true,
      after: { stepRunId: "sr-1", seq: 2n },
    });
    expect(engine.getState().records.map((r) => r.seq)).toEqual([1n, 2n, 3n]);
    expect(engine.getState().status).toBe("live");
    engine.stop();
  });

  it("stop() aborts the stream and makes no further calls", async () => {
    const client = scriptedClient([{ items: [activity(1)] }]);
    const engine = createStepActivity({ client, id: "run-1", step: "implement", attempt: 1n });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);

    const [, options] = client.logs.mock.calls[0] as [unknown, { signal?: AbortSignal }];
    expect(options.signal?.aborted).toBe(false);

    engine.stop();
    expect(options.signal?.aborted).toBe(true);

    await vi.advanceTimersByTimeAsync(20000);
    expect(client.logs).toHaveBeenCalledTimes(1);
  });

  it("loadEarlier pages backward with before+limit 200 and no follow, prepending the result", async () => {
    const client = scriptedClient(
      [{ items: [activity(201), activity(202)] }],
      (req) => {
        const r = req as { before?: { stepRunId: string; seq: bigint }; limit?: bigint };
        expect(r.before).toEqual({ stepRunId: "sr-1", seq: 201n });
        expect(r.limit).toBe(200n);
        return Array.from({ length: 200 }, (_, i) => activity(i + 1));
      },
    );
    const engine = createStepActivity({ client, id: "run-1", step: "implement", attempt: 1n });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);
    engine.loadEarlier();
    await vi.advanceTimersByTimeAsync(0);

    const seqs = engine.getState().records.map((r) => r.seq);
    expect(seqs[0]).toBe(1n);
    expect(seqs.at(-1)).toBe(202n);
    expect(seqs).toHaveLength(202);
    expect(engine.getState().hasEarlier).toBe(true);
    engine.stop();
  });

  it("loadEarlier turns hasEarlier false once a page comes back short of 200", async () => {
    const client = scriptedClient(
      [{ items: [activity(3)] }],
      () => [activity(1), activity(2)],
    );
    const engine = createStepActivity({ client, id: "run-1", step: "implement", attempt: 1n });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);
    engine.loadEarlier();
    await vi.advanceTimersByTimeAsync(0);

    expect(engine.getState().records.map((r) => r.seq)).toEqual([1n, 2n, 3n]);
    expect(engine.getState().hasEarlier).toBe(false);
    engine.stop();
  });

  it("expand fetches one whole record with after+limit 1, replacing the truncated copy", async () => {
    const client = scriptedClient(
      [{ items: [activity(1, { truncated: true, bytes: 70000n })] }],
      (req) => {
        const r = req as { after?: { stepRunId: string; seq: bigint }; limit?: bigint };
        expect(r.after).toEqual({ stepRunId: "sr-1", seq: 0n });
        expect(r.limit).toBe(1n);
        return [activity(1, { truncated: false, bytes: 70000n })];
      },
    );
    const engine = createStepActivity({ client, id: "run-1", step: "implement", attempt: 1n });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);
    engine.expand(1n);
    await vi.advanceTimersByTimeAsync(0);

    expect(engine.getState().records).toHaveLength(1);
    expect(engine.getState().records[0].truncated).toBe(false);
    engine.stop();
  });
});
