// The workers page's own acceptance scenarios: a lane appears for the
// worker holding a live run and disappears from nowhere else, a lane
// survives its run parking on a gate — reading "nothing claimed", never
// "idle" — and a worker's own page shows its live run's heartbeats and
// links back to /runs?worker=<ref>. All against real `mill serve`/`skift
// serve` (docs/adrs/006-real-services-under-every-test.md), never
// `page.reload()` or `waitForTimeout`.
//
// Status carries no project filter, and every spec file shares one
// mill/skift pair (global-setup.ts), so other files' parked/waiting runs
// can keep lanes of their own alive during this suite's run. Assertions
// below are scoped to the lane this file's own run claims, not to the page
// holding exactly one section.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { State } from "./global-setup";
import { callMill, startRun, waitForDone } from "./lib/run";
import { stopByPid } from "./services";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = resolve(__dirname, "testdata", "workflows", "scripted-feature");
const HEARTBEAT_FIXTURE_DIR = resolve(__dirname, "testdata", "workflows", "scripted-feature-heartbeat");

const state = JSON.parse(process.env.STEADING_E2E_STATE ?? "{}") as State;
const bareRepo = join(state.servicesDir, "repo.git");

// createNode mirrors runs-index.spec.ts's own local helper: one fresh node
// under the shared e2e project per scenario. labels is only non-empty for
// AC1's own node — see WORKER_LABEL below.
function createNode(title: string, body: string, labels: string[] = []): string {
  const args = ["create", title, "--body", body, "--socket", state.skiftSocket, "-p", state.project];
  for (const l of labels) args.push("--label", l);
  const created = JSON.parse(execFileSync("skift", args).toString()) as { nodes: { reference: string }[] };
  return created.nodes[0].reference;
}

// A long-lived worker claims "whatever node in the project it can" — which,
// run against this shared e2e project, includes global-setup.ts's own
// `secondNodeRef` ("a second, unclaimed node for the run page's own
// worker"), left ready on purpose for some other spec's worker. Scoping
// AC1's worker and its own node to a label neither that fixture nor any
// other spec's node carries keeps this file's worker_ref lane free of
// runs this spec didn't start.
const WORKER_LABEL = "workers-spec-worker";

function commonArgs(workflow: string, workflowDir: string): string[] {
  return [
    "--socket",
    state.millSocket,
    "--skift-socket",
    state.skiftSocket,
    "--project",
    state.project,
    "--workflow",
    workflow,
    "--workflow-dir",
    workflowDir,
    "--origin",
    bareRepo,
    "--workspace",
    "local",
    "--workspace-dir",
    join(state.servicesDir, "workspaces"),
    "--log-dir",
    join(state.servicesDir, "logs"),
  ];
}

// spawnWorker mirrors runs-index.spec.ts's own: a long-lived `mill work`
// against scripted-feature. --label WORKER_LABEL keeps it from claiming
// anything but the node this test made for it (see WORKER_LABEL above).
function spawnWorker(): ChildProcess {
  return spawn(
    "mill",
    ["work", "--config", "/dev/null", ...commonArgs("scripted-feature", FIXTURE_DIR), "--concurrency", "1", "--label", WORKER_LABEL],
    { env: { ...process.env, MILL_ACCEPTANCE: "1" }, stdio: ["ignore", "pipe", "pipe"] },
  );
}

// gatedRunArgs mirrors runs-index.spec.ts's own: `--tier large` (4) exceeds
// plan-approval's `auto: ... && tier <= feature` (3) threshold, so the run
// scripts through on its own and then genuinely parks at a filed gate.
function spawnGatedRun(nodeRef: string): ChildProcess {
  return spawn("mill", ["run", nodeRef, "--tier", "large", "--no-ask", ...commonArgs("scripted-feature", FIXTURE_DIR)], {
    env: { ...process.env, MILL_ACCEPTANCE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

let heartbeatPushed = false;
// pushHeartbeatWorkflowOnce mirrors step-fidelity.spec.ts's own
// pushWorkflowOnce: scripted-feature-heartbeat is a dedicated fixture this
// spec alone pushes and drives, not registered in global-setup.ts.
function pushHeartbeatWorkflowOnce(): void {
  if (heartbeatPushed) return;
  execFileSync("mill", ["workflow", "push", HEARTBEAT_FIXTURE_DIR, "--socket", state.millSocket, "--scope", "org"], {
    env: { ...process.env, MILL_ACCEPTANCE: "1" },
  });
  heartbeatPushed = true;
}

// spawnHeartbeatRun drives a plain, non-gated run: no --tier/--no-ask, so
// its default tier clears plan-approval's auto policy on its own, leaving
// gather-context's real ~8s terminal.after window as the only pause an
// e2e test needs to land inside.
function spawnHeartbeatRun(nodeRef: string): ChildProcess {
  return spawn("mill", ["run", nodeRef, ...commonArgs("scripted-feature-heartbeat", HEARTBEAT_FIXTURE_DIR)], {
    env: { ...process.env, MILL_ACCEPTANCE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

interface InspectSummary {
  summary?: { run?: { workerRef?: string; status?: string } };
}

// pollInspect polls mill's own Inspect every 200ms until extract(summary)
// yields a defined value satisfying done, or throws after timeoutMs — the
// shape workerRefOf and waitForGateFiled both need, never the screen.
async function pollInspect<T>(
  runId: string,
  extract: (s: InspectSummary) => T | undefined,
  done: (v: T) => boolean,
  label: string,
  timeoutMs: number,
): Promise<T> {
  const start = Date.now();
  for (;;) {
    const res = await callMill<InspectSummary>(state.millSocket, "Inspect", { id: runId });
    const v = extract(res);
    if (v !== undefined && done(v)) return v;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`${label}: run ${runId} did not settle within ${timeoutMs}ms (last: ${v})`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

// workerRefOf waits until runId's run has a worker_ref — the moment a
// worker has claimed it.
function workerRefOf(runId: string, timeoutMs = 10000): Promise<string> {
  return pollInspect(runId, (s) => s.summary?.run?.workerRef, () => true, "workerRefOf", timeoutMs);
}

// waitForGateFiled waits until runId's own status leaves SELECTING/RUNNING
// for WAITING or PARKED — mill's own store, not the CLI process's exit,
// which is not a reliable completion signal and is torn down unconditionally
// in afterAll regardless of whether it has already exited on its own.
async function waitForGateFiled(runId: string, timeoutMs = 15000): Promise<void> {
  await pollInspect(
    runId,
    (s) => s.summary?.run?.status,
    (status) => status === "RUN_STATUS_WAITING" || status === "RUN_STATUS_PARKED",
    "waitForGateFiled",
    timeoutMs,
  );
}

// laneOf returns the <section> whose heading names ref exactly — the same
// DOM node WorkerLanes.tsx keys by React's own `key={l.worker}`, so polling
// this locator across renders observes one lane living or dying, not a
// lane being replaced by a same-named other.
function laneOf(page: Page, ref: string): Locator {
  return page.locator("section").filter({ has: page.locator("h2 .mono", { hasText: new RegExp(`^${ref}$`) }) });
}

test.describe("AC1: a lane appears for the worker holding a live run", () => {
  let worker: ChildProcess | undefined;
  test.afterAll(async () => {
    if (worker?.pid) await stopByPid(worker.pid);
  });

  test("the lane is named by the worker's ref, holds only that run, and idle workers are never claimed a fact", async ({ page }) => {
    const nodeRef = createNode("workers AC1 fixture", "Proves a lane appears for the worker holding a live run; steading#19.", [WORKER_LABEL]);
    worker = spawnWorker();
    const runId = await startRun(state.millSocket, state.project, nodeRef, 15000, ["RUN_STATUS_SELECTING", "RUN_STATUS_RUNNING"]);
    const ref = await workerRefOf(runId);

    await page.goto(`${state.baseURL}/workers/`);
    const lane = laneOf(page, ref);
    await expect(lane).toBeVisible({ timeout: 15000 });
    await expect(lane.locator("article", { hasText: nodeRef })).toBeVisible();
    // Exactly this run, not shared with any other worker's own fixture, and
    // in no other lane on the page (a literal "the whole page has one
    // section" check would be flaky in this shared suite — see file header).
    await expect(lane.locator("article")).toHaveCount(1);
    await expect(page.locator("article", { hasText: nodeRef })).toHaveCount(1);

    await expect(page.getByText("an idle worker is a fact mill does not yet serve")).toBeVisible();

    // The back-link: this lane's ref links to the worker's own page, whose
    // own "see on /runs" link returns to the filtered runs index.
    await page.goto(`${state.baseURL}/workers/${encodeURIComponent(ref)}`);
    await expect(page.locator("h1", { hasText: ref })).toBeVisible();
    await expect(page.locator("article", { hasText: nodeRef })).toBeVisible();
    await page.getByRole("link", { name: /see on \/runs/ }).click();
    await expect(page.locator("article", { hasText: nodeRef })).toBeVisible();
    expect(page.url()).toContain(`/runs?worker=${encodeURIComponent(ref)}`);

    // worker_ref is account@host (mill's own workerRef()), so every
    // scripted-feature run on this host — including AC2's — shares this
    // lane. Killing the worker only drains it: the run stays attached to
    // this worker_ref, RUNNING, until reclaimed. Wait for it to finish
    // before AC2 reuses the lane.
    await waitForDone(state.millSocket, runId, 30000);
  });
});

test.describe("AC2: a parked run holds no worker", () => {
  let proc: ChildProcess | undefined;
  test.afterAll(async () => {
    if (proc?.pid) await stopByPid(proc.pid);
  });

  test("the same lane persists reading 'nothing claimed' once the run parks, never 'idle'", async ({ page }) => {
    const nodeRef = createNode("workers AC2 fixture", "Proves a parked run's lane persists empty, not idle; steading#19.");
    proc = spawnGatedRun(nodeRef);

    // This fixture's scripted turns carry no `after`, so the run may already
    // be parked at the gate by the first poll. Match on any non-terminal
    // status rather than guessing which one is still live.
    const runId = await startRun(state.millSocket, state.project, nodeRef, 15000, [
      "RUN_STATUS_SELECTING",
      "RUN_STATUS_RUNNING",
      "RUN_STATUS_WAITING",
      "RUN_STATUS_PARKED",
    ]);
    const ref = await workerRefOf(runId);
    await waitForGateFiled(runId);

    // The lane for this worker_ref exists — Status's own default statuses
    // (selecting/running/waiting/parked) still name it — but holds nothing:
    // the run released its lease at the gate and left the lane's contents.
    await page.goto(`${state.baseURL}/workers/`);
    const lane = laneOf(page, ref);
    await expect(lane).toBeVisible({ timeout: 15000 });
    await expect(lane.locator("article", { hasText: nodeRef })).toHaveCount(0);
    await expect(lane).toContainText("nothing claimed");
    await expect(lane).not.toContainText("idle");
    await expect(lane.locator("h2").getByText(/^\d+ runs?$/)).toHaveCount(0);

    // The scenario's second half: the run reads as needing a person
    // (cf. runs-index.spec.ts's Scenario 2).
    await page.goto(`${state.baseURL}/runs/?need=person`);
    await expect(page.locator("article", { hasText: nodeRef })).toContainText("a human to answer gate", { timeout: 15000 });
  });
});

test.describe("AC3: a worker's own page shows its live run's heartbeats", () => {
  let proc: ChildProcess | undefined;
  test.afterAll(async () => {
    if (proc?.pid) await stopByPid(proc.pid);
  });

  test("the run's row shows a non-zero heartbeat count while gather-context is still running", async ({ page }) => {
    pushHeartbeatWorkflowOnce();
    const nodeRef = createNode("workers AC3 fixture", "Proves the worker page's own heartbeat count; steading#19.");
    proc = spawnHeartbeatRun(nodeRef);
    const runId = await startRun(state.millSocket, state.project, nodeRef, 10000, ["RUN_STATUS_SELECTING", "RUN_STATUS_RUNNING"]);
    const ref = await workerRefOf(runId);

    // gather-context's own script scripts one heartbeat, then a real ~8s
    // terminal.after wait before it closes — plenty of margin to land here.
    await page.goto(`${state.baseURL}/workers/${encodeURIComponent(ref)}`);
    await expect(page.locator("article", { hasText: nodeRef })).toContainText("1 heartbeat", { timeout: 6000 });
  });
});
