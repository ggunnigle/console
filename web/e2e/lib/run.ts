// startRun and advanceTo poll mill's own StoreService over its unix
// socket — the same Connect protocol the console's proxy forwards
// (internal/server/proxy.go, proven in steading#2's own
// `curl -X POST .../mill.v1.StoreService/Health` example) — never the
// screen and never a CLI shell-out. `mill status`/`mill inspect` print
// human text only; there is no `--output json` to parse (confirmed
// against the real binary: it refuses the flag outright).
import http from "node:http";

// callMill POSTs a Connect-JSON request to method on mill.v1.StoreService,
// over the unix socket at socketPath, and returns the decoded response.
export function callMill<T>(socketPath: string, method: string, body: unknown): Promise<T> {
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath,
        path: `/mill.v1.StoreService/${method}`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Connect-Protocol-Version": "1",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if ((res.statusCode ?? 0) >= 400) {
            reject(new Error(`callMill: ${method}: ${res.statusCode} ${text}`));
            return;
          }
          try {
            resolve(JSON.parse(text) as T);
          } catch (err) {
            reject(new Error(`callMill: ${method}: could not parse response ${text}: ${err}`));
          }
        });
      },
    );
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

interface Run {
  id: string;
}

interface RunSummary {
  run: Run;
}

interface ListRunsResponse {
  runs: RunSummary[];
}

// startRun polls mill's ListRuns until a run naming nodeRef appears in
// project, and returns its id. It does not itself start anything: the
// worker mill work spawns (global-setup.ts) is what claims the node the
// moment it is ready, and "starts" here means the act of filing the node
// that worker then claims (Deliverables: "startRun(nodeRef) starts mill
// work ... and returns the run id from Status"). Polling ListRuns rather
// than restarting a worker per call is what keeps this within the
// acceptance criterion's 10s bound against an already-warm worker.
export async function startRun(
  millSocket: string,
  project: string,
  nodeRef: string,
  timeoutMs = 10000,
): Promise<string> {
  const start = Date.now();
  for (;;) {
    const res = await callMill<ListRunsResponse>(millSocket, "ListRuns", { project, nodeRef });
    // protojson omits a repeated field entirely when it is empty, rather
    // than emitting []; an in-flight ListRuns before the worker has
    // claimed anything looks like {} on the wire, not {"runs":[]}.
    const runs = res.runs ?? [];
    if (runs.length > 0) return runs[0].run.id;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`startRun: no run for ${nodeRef} in ${project} within ${timeoutMs}ms`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

interface StepRun {
  stepName: string;
  attempt: number;
  status: string;
}

interface StepRunDetail {
  stepRun: StepRun;
}

interface InspectResponse {
  summary: { run: { status: string } };
  steps: StepRunDetail[];
}

const RUNNING = "STEP_RUN_STATUS_RUNNING";
const CLOSED = "STEP_RUN_STATUS_CLOSED";
const RUN_DONE = "RUN_STATUS_DONE";
const RUN_TERMINAL = new Set(["RUN_STATUS_DONE", "RUN_STATUS_FAILED"]);

// advanceTo polls mill's Inspect until step's latest attempt is running
// or closed, and returns. It never looks at the screen: this is the same
// polling global-setup.ts uses to wait for the whole scripted run to
// reach `done` before any spec runs.
export async function advanceTo(millSocket: string, runId: string, step: string, timeoutMs = 30000): Promise<void> {
  const start = Date.now();
  for (;;) {
    const res = await callMill<InspectResponse>(millSocket, "Inspect", { id: runId });
    const latest = latestAttempt(res.steps ?? [], step);
    if (latest && (latest.status === RUNNING || latest.status === CLOSED)) return;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`advanceTo: ${step} on run ${runId} did not reach running/closed within ${timeoutMs}ms`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

// waitForDone polls mill's Inspect until runId's run reaches a terminal
// status, and throws if that status is not done — global-setup.ts's own
// use of it is what makes every spec that runs afterward see a finished
// scripted run rather than a race (ADR-006).
export async function waitForDone(millSocket: string, runId: string, timeoutMs = 120000): Promise<void> {
  const start = Date.now();
  for (;;) {
    const res = await callMill<InspectResponse>(millSocket, "Inspect", { id: runId });
    const status = res.summary.run.status;
    if (status === RUN_DONE) return;
    if (RUN_TERMINAL.has(status)) {
      throw new Error(`waitForDone: run ${runId} ended in ${status}, not ${RUN_DONE}`);
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(`waitForDone: run ${runId} did not reach ${RUN_DONE} within ${timeoutMs}ms (last: ${status})`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

function latestAttempt(steps: StepRunDetail[], step: string): StepRun | undefined {
  let latest: StepRun | undefined;
  for (const s of steps) {
    if (s.stepRun.stepName !== step) continue;
    if (!latest || s.stepRun.attempt > latest.attempt) latest = s.stepRun;
  }
  return latest;
}
