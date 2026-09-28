// steading#11's AC4: "A 300 KB scripted tool result renders whole under an
// unfollowed read and with `truncated` under `follow`, expanding per
// step-page." `step-fidelity` is a dedicated fixture workflow this spec
// alone pushes and drives (not registered in global-setup.ts, so it cannot
// affect nodeRef/secondNodeRef or the regressed workflow other specs depend
// on), modeled on `scripted-logs` (web/e2e/testdata/workflows/scripted-logs/)
// but trimmed to this one scenario and sized to the criterion's own number
// rather than resizing scripted-logs's ~77 KB fixture, which step-page.spec.ts
// already owns.
//
// mill's followed-stream truncate() (internal/server/logs.go) clears every
// string and bytes field of a body once it passes its 64 KiB cut point —
// including ToolResult.call_id — so the oversized "big-result-1"/inspect.read
// result arrives on the live tail with no call_id to match its tool_call by,
// and folds.ts's toolResult case falls to its orphan-stderr branch instead of
// ToolRow's own (dead, at this pinned mill SHA) `resultRecord?.truncated`
// branch. That orphan row's ExpandButton does an unfollowed after+limit:1
// read, which returns the body whole (docs/activity.md: "unfollowed reads
// get bodies whole"; internal/server/logs.go:20-23), and the next fold pass
// reattaches it under its tool_call for real — exactly the flow
// step-page.spec.ts:395's smaller-scale test already proves.
import { execFileSync, spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { State } from "./global-setup";
import { callMill, startRun } from "./lib/run";
import { waitForSocket } from "./services";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = resolve(__dirname, "testdata", "workflows", "step-fidelity");

const state = JSON.parse(process.env.STEADING_E2E_STATE ?? "{}") as State;

// createNode mirrors step-page.spec.ts's own local helper: a plain
// execFileSync("skift", ["create", ...]) against the shared skift serve, so
// this spec's fixture never competes with another spec's claim on a shared
// node.
async function createNode(title: string, body: string): Promise<string> {
  const args = ["create", title, "--body", body, "--socket", state.skiftSocket, "-p", state.project];
  const parse = (out: string) => (JSON.parse(out) as { nodes: { reference: string }[] }).nodes[0].reference;
  try {
    return parse(execFileSync("skift", args).toString());
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes("not reachable")) throw err;
    spawn("skift", ["serve", "--socket", state.skiftSocket, "--database-url", state.skiftDatabaseURL], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForSocket(state.skiftSocket, 15000);
    return parse(execFileSync("skift", args).toString());
  }
}

let pushed = false;
// pushWorkflowOnce pushes step-fidelity the first time any test in this file
// needs it; mill workflow push is a no-op to push the same content twice,
// but there is no need to pay even that cost more than once per run.
function pushWorkflowOnce(): void {
  if (pushed) return;
  execFileSync("mill", ["workflow", "push", FIXTURE_DIR, "--socket", state.millSocket, "--scope", "org"], {
    env: { ...process.env, MILL_ACCEPTANCE: "1" },
  });
  pushed = true;
}

function commonArgs(): string[] {
  return [
    "--socket",
    state.millSocket,
    "--skift-socket",
    state.skiftSocket,
    "--project",
    state.project,
    "--workflow",
    "step-fidelity",
    "--workflow-dir",
    FIXTURE_DIR,
    "--origin",
    join(state.servicesDir, "repo.git"),
    "--workspace",
    "local",
    "--workspace-dir",
    join(state.servicesDir, "workspaces"),
    "--log-dir",
    join(state.servicesDir, "logs"),
  ];
}

// runToDone drives nodeRef's node through step-fidelity in the foreground,
// the same one-shot pattern scripted-logs's own "a finished attempt" fixture
// uses: execFileSync throws on a nonzero exit, so a fixture that fails to
// reach done fails this call loudly rather than leaving a half-finished run
// for the expand scenario to read.
function runToDone(nodeRef: string): void {
  execFileSync("mill", ["run", nodeRef, ...commonArgs(), "--no-ask"], { env: { ...process.env, MILL_ACCEPTANCE: "1" } });
}

interface InspectStepRun {
  id: string;
  stepName: string;
  attempt: number;
  status: string;
}
interface InspectResponse {
  steps: { stepRun: InspectStepRun }[];
}

async function findStepRun(runId: string, step: string): Promise<InspectStepRun | undefined> {
  const res = await callMill<InspectResponse>(state.millSocket, "Inspect", { id: runId });
  let latest: InspectStepRun | undefined;
  for (const s of res.steps ?? []) {
    if (s.stepRun.stepName !== step) continue;
    if (!latest || s.stepRun.attempt > latest.attempt) latest = s.stepRun;
  }
  return latest;
}

test.describe("a finished step-fidelity attempt", () => {
  let stepHref: string;

  test.beforeAll(async () => {
    pushWorkflowOnce();
    const nodeRef = await createNode(
      "step-fidelity: a 300 KB scripted tool result",
      "Driven to done in the foreground so AC4's truncated/expand scenario reads a settled backlog.",
    );
    runToDone(nodeRef);
    const runId = await startRun(state.millSocket, state.project, nodeRef, 10000);
    const step = await findStepRun(runId, "implement");
    if (!step) throw new Error(`finished step-fidelity fixture: no implement step run for ${runId}`);
    stepHref = `/runs/${runId}/steps/${step.id}`;
  });

  test("a 300 KB tool result truncates on the live tail and renders whole once expanded", async ({ page }) => {
    await page.goto(`${state.baseURL}${stepHref}`);
    await expect(page.getByTestId("transcript")).toBeVisible();

    // Truncated under follow: the oversized result arrives on the initial
    // tail+follow open as an orphan stderr row (ToolRow's own
    // `resultRecord?.truncated` branch never fires — see the file header),
    // with its ExpandButton showing the cut record's own byte count.
    const orphanRow = page.locator("[data-seq]", { hasText: "orphan result for" });
    await expect(orphanRow).toBeVisible();
    const expandButton = orphanRow.getByRole("button", { name: /show full/ });
    await expect(expandButton).toBeVisible();

    // Whole under an unfollowed read, expanding per step-page: clicking
    // "show full" calls expand() (web/src/services/mill/logs.ts), an
    // after+limit:1 read with no follow, which returns the body whole.
    await expandButton.click();
    await expect(page.getByText("orphan result for")).toHaveCount(0);

    // The orphan row is gone and the real inspect.read tool call now shows
    // its full ~300 KB content, no truncation marker: the first and last of
    // its 3,452 filler lines are both visible, and its header shows the
    // whole content's byte count rather than "cut · N B".
    const toolRow = page.locator("[data-seq]", { hasText: "inspect.read" });
    await toolRow.getByRole("button", { name: /inspect\.read/ }).click();
    await expect(toolRow.getByText("line 00000")).toBeVisible();
    await expect(toolRow.getByText("line 03451")).toBeVisible();
    await expect(toolRow.getByText(/^\d+ b$/)).toBeVisible();
    await expect(toolRow.getByText(/^cut ·/)).toHaveCount(0);
  });
});
