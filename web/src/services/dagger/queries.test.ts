import { describe, expect, it } from "vitest";
import { nodeKey, projectKey } from "./queries";

describe("dagger query keys", () => {
  it("nodeKey is deterministic for the same input", () => {
    expect(nodeKey({ node: "steading#7" })).toEqual(nodeKey({ node: "steading#7" }));
  });

  it("nodeKey differs across nodes", () => {
    expect(nodeKey({ node: "steading#7" })).not.toEqual(nodeKey({ node: "steading#8" }));
  });

  it("projectKey is deterministic for the same input", () => {
    expect(projectKey({ project: "steading" })).toEqual(projectKey({ project: "steading" }));
  });

  it("projectKey differs across projects", () => {
    expect(projectKey({ project: "steading" })).not.toEqual(projectKey({ project: "other" }));
  });
});
