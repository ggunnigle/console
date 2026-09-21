// A population of runs for the runs index: every state `mill status` can
// list and every sentence `mill explain` can say, on one workflow, so the
// index views can be compared on the same facts. The existing run page's
// run is one of them.
import type { Run } from "./types";
import { run as runPage } from "./run";
import { ago, build, mk } from "./synth";
import { history } from "./history";

// Gate nodes are dagger's; the console reads their title through GetNode.
// Keyed by node id, as `Run.gate_node_id` names them.
export const gateNodes: Record<string, { reference: string; title: string }> = {
  "01M2Z6GATE0000000000000015": { reference: "steading#15", title: "Approve the plan for the runs index" },
  "01M2Z6GATE0000000000000019": { reference: "steading#19", title: "clean-tree failed 3 times on steading#9: keep going?" },
  "01M2Z6GATE0000000000000021": { reference: "steading#21", title: "Merge steading#11 (PR #44)" },
};

const waitingOnPlan = mk({
  id: "01M2Z7RUN0FLEET00000000014",
  node_ref: "steading#14",
  node_title: "Runs index: the honest table",
  node_number: 14,
  status: "waiting",
  gate_node_id: "01M2Z6GATE0000000000000015",
  worker_ref: "core/mill-2",
  branch: "mill/steading-14",
  created_at: ago(41),
  step_runs: build("01M2Z7RUN0FLEET00000000014", [
    ["toolchain", 1, "closed", 41, 40, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 40, 35, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:0c1e…" } }],
    ["think", 1, "closed", 35, 30, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:88fa…" } }],
    ["plan", 1, "closed", 30, 23, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:5d20…", path: "docs/plans/2026-09-20-runs-index.md" } }],
    ["review-plan", 1, "closed", 23, 19, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } }],
    ["plan-approval", 1, "running", 19, undefined],
  ]),
});

const parkedOnRetries = mk({
  id: "01M2Z7RUN0FLEET00000000009",
  node_ref: "steading#9",
  node_title: "Watch hook: subscribe before fetch",
  node_number: 9,
  status: "parked",
  parked_reason: "retries",
  gate_node_id: "01M2Z6GATE0000000000000019",
  worker_ref: "core/mill-1",
  branch: "mill/steading-9",
  created_at: ago(138),
  step_runs: build("01M2Z7RUN0FLEET00000000009", [
    ["toolchain", 1, "closed", 138, 137, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 137, 131, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:a4b1…" } }],
    ["think", 1, "closed", 131, 126, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:c7d9…" } }],
    ["plan", 1, "closed", 126, 118, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:e2f0…" } }],
    ["review-plan", 1, "closed", 118, 113, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } }],
    ["plan-approval", 1, "closed", 113, 112, { auto_approved: true, evidence: { kind: "gate", gate: "steading#9", auto: true } }],
    ["implement", 1, "closed", 112, 88, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:1a2b…" } }],
    ["simplify", 1, "closed", 88, 82, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:3c4d…" } }],
    ["commit", 1, "closed", 82, 80, { exit: { status: 0 }, evidence: { kind: "commit", commit: "7e91f03" } }],
    ["clean-tree", 1, "failed", 80, 79.9, { exit: { status: 1 }, evidence: { kind: "exit", status: 1, output: " M web/src/gen/mill/v1/store_pb.ts" } }],
    ["clean-tree", 2, "failed", 79.9, 79.8, { exit: { status: 1 }, evidence: { kind: "exit", status: 1, output: " M web/src/gen/mill/v1/store_pb.ts" } }],
    ["clean-tree", 3, "failed", 79.8, 79.7, { exit: { status: 1 }, evidence: { kind: "exit", status: 1, output: " M web/src/gen/mill/v1/store_pb.ts" } }],
  ]),
});

const stalledNoWorker = mk({
  id: "01M2Z7RUN0FLEET00000000016",
  node_ref: "steading#16",
  node_title: "Workers page: runs and heartbeats by worker_ref",
  node_number: 16,
  status: "running",
  worker_ref: "core/mill-3",
  branch: "mill/steading-16",
  created_at: ago(26),
  step_runs: build("01M2Z7RUN0FLEET00000000016", [
    ["toolchain", 1, "closed", 26, 25, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 25, 19, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:9f8e…" } }],
    ["think", 1, "aborted", 19, 9, { exit: { status: 137, reason: "worker lost heartbeat" } }],
  ]),
});

const selecting = mk({
  id: "01M2Z7RUN0FLEET00000000017",
  node_ref: "steading#17",
  node_title: "Cost buckets: tokens by day on the project page",
  node_number: 17,
  status: "selecting",
  worker_ref: "",
  branch: "",
  created_at: ago(0.5),
  step_runs: [],
});

const implementing = mk({
  id: "01M2Z7RUN0FLEET00000000011",
  node_ref: "steading#11",
  node_title: "Inbox: gates, parked and failed runs as one derivation",
  node_number: 11,
  status: "running",
  worker_ref: "core/mill-3",
  branch: "mill/steading-11",
  created_at: ago(19),
  step_runs: build("01M2Z7RUN0FLEET00000000011", [
    ["toolchain", 1, "closed", 19, 18, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 18, 14, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:b1c2…" } }],
    ["think", 1, "closed", 14, 11, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:d3e4…" } }],
    ["plan", 1, "closed", 11, 7, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:f5a6…" } }],
    ["review-plan", 1, "closed", 7, 5, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } }],
    ["plan-approval", 1, "closed", 5, 5, { auto_approved: true, evidence: { kind: "gate", gate: "steading#11", auto: true } }],
    ["implement", 1, "running", 5, undefined],
  ]),
});

const done = mk({
  id: "01M2Z7RUN0FLEET00000000008",
  node_ref: "steading#8",
  node_title: "Shell: sidebar, health dots, and the assistant rail",
  node_number: 8,
  status: "done",
  worker_ref: "core/mill-2",
  branch: "mill/steading-8",
  created_at: ago(214),
  ended_at: ago(131),
  step_runs: build("01M2Z7RUN0FLEET00000000008", [
    ["toolchain", 1, "closed", 214, 213, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 213, 207, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:1111…" } }],
    ["think", 1, "closed", 207, 201, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:2222…" } }],
    ["plan", 1, "closed", 201, 194, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:3333…" } }],
    ["review-plan", 1, "closed", 194, 190, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } }],
    ["plan-approval", 1, "closed", 190, 190, { auto_approved: true, evidence: { kind: "gate", gate: "steading#8", auto: true } }],
    ["implement", 1, "closed", 190, 166, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:4444…" } }],
    ["simplify", 1, "closed", 166, 160, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:5555…" } }],
    ["commit", 1, "closed", 160, 158, { exit: { status: 0 }, evidence: { kind: "commit", commit: "3b9d2e1" } }],
    ["clean-tree", 1, "closed", 158, 157.9, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["pr", 1, "closed", 157.9, 156, { exit: { status: 0 }, evidence: { kind: "url", url: "https://github.com/steading-ai/steading/pull/38" } }],
    ["review", 1, "closed", 156, 147, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } }],
    ["merge", 1, "closed", 147, 131, { evidence: { kind: "status", status: "merged" } }],
  ]),
});

const failed = mk({
  id: "01M2Z7RUN0FLEET00000000010",
  node_ref: "steading#10",
  node_title: "Paper test: derive.py agrees with rounds.ts",
  node_number: 10,
  status: "failed",
  worker_ref: "core/mill-1",
  branch: "mill/steading-10",
  created_at: ago(96),
  ended_at: ago(52),
  step_runs: build("01M2Z7RUN0FLEET00000000010", [
    ["toolchain", 1, "closed", 96, 95, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 95, 90, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:6666…" } }],
    ["think", 1, "closed", 90, 84, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:7777…" } }],
    ["plan", 1, "closed", 84, 77, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:8888…" } }],
    ["review-plan", 1, "closed", 77, 72, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "revise", findings: [{ severity: "blocking", criterion: "AC-2", summary: "The plan re-implements rounds() in Python by hand instead of reading workload.json." }] } }],
    ["plan", 2, "closed", 72, 65, { feedback_from: "0010-05", exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:9999…" } }],
    ["review-plan", 2, "closed", 65, 60, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "revise", findings: [{ severity: "blocking", criterion: "AC-2", summary: "Still no shared fixture; the two derivations can drift." }] } }],
    ["plan", 3, "closed", 60, 55, { feedback_from: "0010-07", exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:aaaa…" } }],
    ["review-plan", 3, "failed", 55, 52, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "revise", findings: [{ severity: "blocking", criterion: "AC-2", summary: "Retries exhausted with the fixture still unshared." }] } }],
  ]),
});

const mergeGate = mk({
  id: "01M2Z7RUN0FLEET00000000013",
  node_ref: "steading#13",
  node_title: "Step page: transcript, evidence, cost tabs",
  node_number: 13,
  status: "waiting",
  gate_node_id: "01M2Z6GATE0000000000000021",
  worker_ref: "core/mill-1",
  branch: "mill/steading-13",
  created_at: ago(163),
  step_runs: build("01M2Z7RUN0FLEET00000000013", [
    ["toolchain", 1, "closed", 163, 162, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 162, 156, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:bbbb…" } }],
    ["think", 1, "closed", 156, 150, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:cccc…" } }],
    ["plan", 1, "closed", 150, 143, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:dddd…" } }],
    ["review-plan", 1, "closed", 143, 139, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } }],
    ["plan-approval", 1, "closed", 139, 139, { auto_approved: true, evidence: { kind: "gate", gate: "steading#13", auto: true } }],
    ["implement", 1, "closed", 139, 111, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:eeee…" } }],
    ["simplify", 1, "closed", 111, 104, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:ffff…" } }],
    ["commit", 1, "closed", 104, 102, { exit: { status: 0 }, evidence: { kind: "commit", commit: "c0ffee1" } }],
    ["clean-tree", 1, "closed", 102, 101.9, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["pr", 1, "closed", 101.9, 100, { exit: { status: 0 }, evidence: { kind: "url", url: "https://github.com/steading-ai/steading/pull/44" } }],
    ["review", 1, "closed", 100, 91, { exit: { status: 0 }, evidence: { kind: "verdict", decision: "approve", findings: [] } }],
    ["merge", 1, "running", 91, undefined],
  ]),
});

export const fleet: Run[] = [runPage, waitingOnPlan, parkedOnRetries, stalledNoWorker, selecting, implementing, mergeGate, failed, done];

export const runs: Record<string, Run> = Object.fromEntries([...fleet, ...history].map((r) => [r.id, r]));
