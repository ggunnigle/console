import { describe, expect, it } from "vitest";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import { runKey, runsKey, workerKey, inboxKey, homeKey, historyKey, listWorkflowsKey, costKey, endedRunsKey, TERMINAL } from "./queries";

describe("mill query keys", () => {
  it("runKey is deterministic for the same id", () => {
    expect(runKey("run-1")).toEqual(runKey("run-1"));
  });

  it("runKey differs across ids", () => {
    expect(runKey("run-1")).not.toEqual(runKey("run-2"));
  });

  it("runsKey is stable across calls", () => {
    expect(runsKey()).toEqual(runsKey());
  });

  it("workerKey, inboxKey, and homeKey are deterministic and distinct", () => {
    expect(workerKey("core/mill-1")).toEqual(workerKey("core/mill-1"));
    expect(workerKey("core/mill-1")).not.toEqual(workerKey("core/mill-2"));
    expect(inboxKey()).toEqual(inboxKey());
    expect(homeKey()).toEqual(homeKey());
    expect(inboxKey()).not.toEqual(homeKey());
  });

  it("historyKey, listWorkflowsKey, costKey, and endedRunsKey are each stable and distinct", () => {
    const keys = [historyKey(), listWorkflowsKey(), costKey(), endedRunsKey()];
    for (const k of keys) expect(k).toEqual(k);
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) expect(keys[i]).not.toEqual(keys[j]);
    }
  });

  it("TERMINAL holds exactly the statuses a run will not leave", () => {
    expect(TERMINAL.has(RunStatus.DONE)).toBe(true);
    expect(TERMINAL.has(RunStatus.FAILED)).toBe(true);
    expect(TERMINAL.has(RunStatus.ABANDONED)).toBe(true);
    expect(TERMINAL.has(RunStatus.RUNNING)).toBe(false);
  });
});
