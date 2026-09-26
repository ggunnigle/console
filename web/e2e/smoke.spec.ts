// The one acceptance scenario steading#6 names: the console loads at the
// binary's own address, its config says local mode, and /runs lists the
// scripted run global-setup.ts drove to done — read through the binary's
// own /mill proxy (internal/server/proxy.go), the same path a browser
// takes, never a raw socket or a CLI shell-out (docs/adrs/006).
import { expect, test } from "@playwright/test";
import type { State } from "./global-setup";

const state = JSON.parse(process.env.STEADING_E2E_STATE ?? "{}") as State;

test("console loads, reports local mode, and lists the scripted run", async ({ page, request }) => {
  await page.goto(state.baseURL);
  await expect(page).toHaveTitle(/steading/i);

  const config = await (await page.request.get(`${state.baseURL}/config.json`)).json();
  expect(config.mode).toBe("local");

  const runs = await (
    await request.post(`${state.baseURL}/mill/mill.v1.StoreService/ListRuns`, {
      data: { project: "steading-e2e", nodeRef: state.nodeRef },
    })
  ).json();
  expect(runs.runs).toHaveLength(1);
  expect(runs.runs[0].run.nodeRef).toBe(state.nodeRef);
  expect(runs.runs[0].run.status).toBe("RUN_STATUS_DONE");
});

// A route loaded fresh, with no prior navigation, is the app and not the
// file server's 404: the bundle's routes are the browser's, and the binary
// answers every one of them with index.html (internal/server/handler.go).
test("a deep link to a run loads the app on a fresh page", async ({ page, request }) => {
  const runs = await (
    await request.post(`${state.baseURL}/mill/mill.v1.StoreService/ListRuns`, {
      data: { project: "steading-e2e", nodeRef: state.nodeRef },
    })
  ).json();
  const response = await page.goto(`${state.baseURL}/runs/${runs.runs[0].run.id}`);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/steading/i);
  await expect(page.getByText("404 page not found")).toHaveCount(0);
});
