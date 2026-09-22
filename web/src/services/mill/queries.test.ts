import { describe, expect, it } from "vitest";
import { runKey, runsKey, workerKey, inboxKey, homeKey } from "./queries";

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
});
