import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ConfigModule from "./config";

const doc = {
  mode: "local" as const,
  name: "steading",
  services: { mill: "/mill", dagger: "/dagger" },
};

// config.ts memoizes at module scope, so each spec needs its own module
// instance — otherwise the first test's fetch would satisfy every other
// test's assertions too.
async function freshConfig(): Promise<typeof ConfigModule> {
  vi.resetModules();
  return import("./config");
}

describe("config", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(doc), { status: 200 })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loadConfig fetches /config.json and resolves it", async () => {
    const { loadConfig } = await freshConfig();
    const config = await loadConfig();
    expect(config).toEqual(doc);
    expect(fetch).toHaveBeenCalledWith("/config.json");
  });

  it("loadConfig fetches only once across repeated calls", async () => {
    const { loadConfig } = await freshConfig();
    await loadConfig();
    await loadConfig();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("getConfig returns what loadConfig resolved", async () => {
    const { loadConfig, getConfig } = await freshConfig();
    await loadConfig();
    expect(getConfig()).toEqual(doc);
  });

  it("getConfig throws if called before loadConfig resolves", async () => {
    const { getConfig } = await freshConfig();
    expect(() => getConfig()).toThrow(/before loadConfig/);
  });
});
