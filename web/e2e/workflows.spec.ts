// steading#20's four acceptance criteria: two versions of scripted-feature
// listed newest first (AC1), the regressed version's funnel showing exactly
// where it died (AC2), the ?since= window changing without a full page
// navigation (AC3), and unit=usd showing a dash rather than a fabricated
// dollar amount, since scripted-feature's own fixture scripts carry no
// usage events at all (AC4 — the priced-dollar rendering path, where a real
// mill-reported `usd` renders instead of a dash, is proven end to end
// against step-fidelity's priced fixture in step-fidelity.spec.ts, the one
// e2e workflow whose fixture actually carries usage).
// global-setup.ts drives both fixtures to a terminal state before any spec
// runs (ADR-006); this spec only reads what is already in the ledger,
// through the steading binary's own /mill proxy and a real browser.
import { expect, test, type Page } from "@playwright/test";
import type { State } from "./global-setup";

const state = JSON.parse(process.env.STEADING_E2E_STATE ?? "{}") as State;

interface WorkflowRow {
  id: string;
  version: string;
}

async function workflowVersions(request: import("@playwright/test").APIRequestContext): Promise<WorkflowRow[]> {
  const res = await request.post(`${state.baseURL}/mill/mill.v1.StoreService/ListWorkflows`, {
    data: { name: "scripted-feature", allVersions: true },
  });
  const body = (await res.json()) as { workflows?: WorkflowRow[] };
  return body.workflows ?? [];
}

// steading serves the bundle with a plain http.FileServerFS and no SPA
// fallback (internal/server/handler.go), so a direct GET of a client route
// like /workflows 404s — the app can only be reached by loading the root
// document and letting the router's own Link navigate from there, the way
// a browser actually would.
async function gotoWorkflows(page: Page): Promise<void> {
  await page.goto(state.baseURL);
  await page.getByRole("link", { name: "Workflows" }).click();
  await expect(page).toHaveURL(/\/workflows$/);
}

function versionSection(page: Page, version: string) {
  return page.locator("section").filter({ hasText: `scripted-feature@${version.slice(0, 7)}` });
}

// getByText(exact: true) rather than hasText's substring match — "review"
// would otherwise also match the "review-plan" row, since hasText matches
// anywhere in the row's full text.
function diedCell(section: ReturnType<typeof versionSection>, step: string) {
  const row = section.locator("tbody tr").filter({ has: section.page().getByText(step, { exact: true }) });
  return row.locator("td").nth(2);
}

test("both versions of scripted-feature are listed, newest first", async ({ page, request }) => {
  const versions = await workflowVersions(request);
  expect(versions).toHaveLength(2);
  const regressed = versions.find((w) => w.id === state.regressedWorkflowId);
  expect(regressed).toBeDefined();

  await gotoWorkflows(page);
  const headings = page.getByRole("heading", { name: /scripted-feature@/ });
  await expect(headings).toHaveCount(2);
  await expect(headings.first()).toContainText(regressed!.version.slice(0, 7));
});

test("the regressed version's funnel dies at review-plan, the original dies nowhere", async ({ page, request }) => {
  const versions = await workflowVersions(request);
  const regressed = versions.find((w) => w.id === state.regressedWorkflowId)!;
  const original = versions.find((w) => w.id !== state.regressedWorkflowId)!;

  await gotoWorkflows(page);

  const regressedSection = versionSection(page, regressed.version);
  await expect(diedCell(regressedSection, "review-plan")).toHaveText("1");
  for (const step of ["toolchain", "gather-context", "think", "plan", "plan-approval", "implement", "simplify", "commit", "clean-tree", "review"]) {
    await expect(diedCell(regressedSection, step)).toHaveText("·");
  }

  const originalSection = versionSection(page, original.version);
  for (const step of ["toolchain", "gather-context", "think", "plan", "review-plan", "plan-approval", "implement", "simplify", "commit", "clean-tree", "review"]) {
    await expect(diedCell(originalSection, step)).toHaveText("·");
  }
});

test("?since= changes the window without a full page navigation", async ({ page }) => {
  await gotoWorkflows(page);

  const root = await page.locator("#root").elementHandle();
  await page.getByRole("link", { name: "30d" }).click();
  await expect(page).toHaveURL(/since=30/);
  const stillSameNode = await page.evaluate((el) => document.getElementById("root") === el, root);
  expect(stillSameNode).toBe(true);
});

test("?unit=usd shows a dash, not a fabricated dollar figure, when nothing on this version was priced", async ({ page, request }) => {
  const versions = await workflowVersions(request);
  const regressed = versions.find((w) => w.id === state.regressedWorkflowId)!;

  await gotoWorkflows(page);
  const heading = versionSection(page, regressed.version).locator("h2");
  const total = heading.locator("span.ml-auto");
  await expect(total).toContainText("tokens");

  await page.getByRole("radio", { name: "$", exact: true }).click();
  await expect(page).toHaveURL(/unit=usd/);
  await expect(total).toHaveText("—");
  await expect(total).toHaveAttribute("title", "no dollar figure on this total");
});
