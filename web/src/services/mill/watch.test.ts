import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "@bufbuild/protobuf";
import { RunSchema, RunSummarySchema, RunStatus, type RunSummary } from "@/gen/mill/v1/mill_pb";
import { StatusResponseSchema, type StatusResponse } from "@/gen/mill/v1/store_pb";
import { createMillWatch, MILL_POLL_INTERVAL_MS } from "./watch";
import { runKey, runsKey } from "./queries";

// The one mocked mill wire in the repo (see AGENTS.md): createMillWatch
// takes a client and a queryClient as plain arguments, so the state
// machine is exercised directly, with no real transport in the loop.

function summary(id: string, status: RunStatus, currentStep = "plan"): RunSummary {
  return create(RunSummarySchema, {
    run: create(RunSchema, { id, status, workerRef: "core/mill-1" }),
    currentStep,
  });
}

function statusResponse(runs: RunSummary[]): StatusResponse {
  return create(StatusResponseSchema, { runs });
}

function makeClient(responses: (StatusResponse | Error)[]) {
  const status = vi.fn();
  for (const response of responses) {
    if (response instanceof Error) status.mockRejectedValueOnce(response);
    else status.mockResolvedValueOnce(response);
  }
  return { status };
}

describe("createMillWatch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("holds a request behind whenReady until the first tick resolves", async () => {
    const client = makeClient([statusResponse([])]);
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

  it("invalidates exactly runKey(id) and runsKey() for a status change outside attention/terminal with no step change", async () => {
    const client = makeClient([
      statusResponse([summary("run-1", RunStatus.SELECTING)]),
      statusResponse([summary("run-1", RunStatus.RUNNING)]),
    ]);
    const queryClient = { invalidateQueries: vi.fn() };
    const engine = createMillWatch({ client, queryClient });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);
    queryClient.invalidateQueries.mockClear();

    await vi.advanceTimersByTimeAsync(MILL_POLL_INTERVAL_MS);

    const invalidated = queryClient.invalidateQueries.mock.calls.map(([arg]) => arg.queryKey);
    expect(invalidated).toEqual([runKey("run-1"), runsKey()]);
    engine.stop();
  });

  it("marks stale on a failed tick without throwing, and clears it on the next success", async () => {
    const client = makeClient([statusResponse([]), new Error("mill unreachable"), statusResponse([])]);
    const queryClient = { invalidateQueries: vi.fn() };
    const engine = createMillWatch({ client, queryClient });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.getState()).toEqual({ ready: true, stale: false });

    await vi.advanceTimersByTimeAsync(MILL_POLL_INTERVAL_MS);
    expect(engine.getState()).toEqual({ ready: true, stale: true });

    await vi.advanceTimersByTimeAsync(MILL_POLL_INTERVAL_MS);
    expect(engine.getState()).toEqual({ ready: true, stale: false });

    expect(client.status).toHaveBeenCalledTimes(3);
    engine.stop();
  });

  it("stop() clears the timer so no further Status calls fire", async () => {
    const client = makeClient([statusResponse([]), statusResponse([])]);
    const queryClient = { invalidateQueries: vi.fn() };
    const engine = createMillWatch({ client, queryClient });

    engine.start();
    await vi.advanceTimersByTimeAsync(0);
    engine.stop();
    const callsAtStop = client.status.mock.calls.length;

    await vi.advanceTimersByTimeAsync(MILL_POLL_INTERVAL_MS * 2);

    expect(client.status).toHaveBeenCalledTimes(callsAtStop);
  });
});
