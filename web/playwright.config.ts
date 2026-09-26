import { defineConfig } from "@playwright/test";

// One project: the whole point is a real browser against real services
// (docs/adrs/006-real-services-under-every-test.md), not cross-browser
// coverage. testMatch is narrowed to *.spec.ts so this never picks up
// e2e/lib/run.test.ts, which is a Vitest unit test (vite.config.ts narrows
// Vitest the other way, to *.test.ts, for the same reason).
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  // Real postgres, skift serve, mill serve, a scripted worker run and the
  // steading binary all start in globalSetup before the first test — slow
  // next to a typical Playwright suite, so the timeouts are generous.
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    trace: "retain-on-failure",
  },
});
