import { describe, expect, it } from "vitest";
import { progress } from "./history";
import { workload } from "./testdata/workload";

describe("progress", () => {
  it("widgets#1 is one of five descendants done, one dropped excluded", () => {
    expect(progress(workload.nodes, "widgets#1")).toEqual({ done: 1, total: 5, partial: false });
  });

  it("marks the fraction partial when the fetched page hit its cap", () => {
    expect(progress(workload.nodes, "widgets#1", workload.nodes.length)).toEqual({ done: 1, total: 5, partial: true });
  });
});
