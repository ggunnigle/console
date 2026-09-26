// A population of runs for the runs index: every state `mill status` can
// list and every sentence `mill explain` can say, on one workflow, so the
// index views can be compared on the same facts. The existing run page's
// run is one of them.
import { RunStatus, ParkedReason, StepRunStatus, VerdictDecision, FindingSeverity } from "@/gen/mill/v1/mill_pb";
import { ExitReason } from "@/gen/harness/v1/harness_pb";
import type { ConsoleRun } from "@/domain/run";
import { run as runPage } from "./scripted-run";
import { ago, build, mk } from "./synth";
import {
  artifactEvidence,
  commitEvidence,
  exit,
  exitEvidence,
  finding,
  gateEvidence,
  statusEvidence,
  urlEvidence,
  verdictEvidence,
} from "./build";
import { history } from "./history";

// Gate nodes are dagger's; the console reads their title through GetNode.
// Keyed by node id, as `Run.gate_node_id` names them.
export const gateNodes: Record<string, { reference: string; title: string }> = {
  "01M2Z6GATE0000000000000015": { reference: "steading#15", title: "Approve the plan for the runs index" },
  "01M2Z6GATE0000000000000019": { reference: "steading#19", title: "clean-tree failed 3 times on steading#9: keep going?" },
  "01M2Z6GATE0000000000000021": { reference: "steading#21", title: "Merge steading#11 (PR #44)" },
  "01M2Z6NODE0000000000000013": { reference: "steading#13", title: "Approve the plan for steading#12?" },
};

const waitingOnPlan = mk({
  id: "01M2Z7RUN0FLEET00000000014",
  nodeRef: "steading#14",
  nodeTitle: "Runs index: the honest table",
  nodeNumber: 14,
  status: RunStatus.WAITING,
  gateNodeId: "01M2Z6GATE0000000000000015",
  workerRef: "core/mill-2",
  branch: "mill/steading-14",
  createdAtMs: ago(41),
  stepRuns: build("01M2Z7RUN0FLEET00000000014", [
    ["toolchain", 1, StepRunStatus.CLOSED, 41, 40, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 40, 35, { exit: exit(0), evidence: artifactEvidence("sha256:0c1e…") }],
    ["think", 1, StepRunStatus.CLOSED, 35, 30, { exit: exit(0), evidence: artifactEvidence("sha256:88fa…") }],
    ["plan", 1, StepRunStatus.CLOSED, 30, 23, { exit: exit(0), evidence: artifactEvidence("sha256:5d20…") }],
    [
      "review-plan",
      1,
      StepRunStatus.CLOSED,
      23,
      19,
      { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) },
    ],
    ["plan-approval", 1, StepRunStatus.RUNNING, 19, undefined],
  ]),
});

const parkedOnRetries = mk({
  id: "01M2Z7RUN0FLEET00000000009",
  nodeRef: "steading#9",
  nodeTitle: "Watch hook: subscribe before fetch",
  nodeNumber: 9,
  status: RunStatus.PARKED,
  parkedReason: ParkedReason.RETRIES,
  gateNodeId: "01M2Z6GATE0000000000000019",
  workerRef: "core/mill-1",
  branch: "mill/steading-9",
  createdAtMs: ago(138),
  stepRuns: build("01M2Z7RUN0FLEET00000000009", [
    ["toolchain", 1, StepRunStatus.CLOSED, 138, 137, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 137, 131, { exit: exit(0), evidence: artifactEvidence("sha256:a4b1…") }],
    ["think", 1, StepRunStatus.CLOSED, 131, 126, { exit: exit(0), evidence: artifactEvidence("sha256:c7d9…") }],
    ["plan", 1, StepRunStatus.CLOSED, 126, 118, { exit: exit(0), evidence: artifactEvidence("sha256:e2f0…") }],
    [
      "review-plan",
      1,
      StepRunStatus.CLOSED,
      118,
      113,
      { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) },
    ],
    [
      "plan-approval",
      1,
      StepRunStatus.CLOSED,
      113,
      112,
      { autoApproved: true, evidence: gateEvidence("01M2Z6GATE0000000000000019") },
    ],
    ["implement", 1, StepRunStatus.CLOSED, 112, 88, { exit: exit(0), evidence: artifactEvidence("sha256:1a2b…") }],
    ["simplify", 1, StepRunStatus.CLOSED, 88, 82, { exit: exit(0), evidence: artifactEvidence("sha256:3c4d…") }],
    ["commit", 1, StepRunStatus.CLOSED, 82, 80, { exit: exit(0), evidence: commitEvidence("7e91f03") }],
    [
      "clean-tree",
      1,
      StepRunStatus.FAILED,
      80,
      79.9,
      { exit: exit(1), evidence: exitEvidence(1, " M web/src/gen/mill/v1/store_pb.ts") },
    ],
    [
      "clean-tree",
      2,
      StepRunStatus.FAILED,
      79.9,
      79.8,
      { exit: exit(1), evidence: exitEvidence(1, " M web/src/gen/mill/v1/store_pb.ts") },
    ],
    [
      "clean-tree",
      3,
      StepRunStatus.FAILED,
      79.8,
      79.7,
      { exit: exit(1), evidence: exitEvidence(1, " M web/src/gen/mill/v1/store_pb.ts") },
    ],
  ]),
});

const stalledNoWorker = mk({
  id: "01M2Z7RUN0FLEET00000000016",
  nodeRef: "steading#16",
  nodeTitle: "Workers page: runs and heartbeats by worker_ref",
  nodeNumber: 16,
  status: RunStatus.RUNNING,
  workerRef: "core/mill-3",
  branch: "mill/steading-16",
  createdAtMs: ago(26),
  stepRuns: build("01M2Z7RUN0FLEET00000000016", [
    ["toolchain", 1, StepRunStatus.CLOSED, 26, 25, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 25, 19, { exit: exit(0), evidence: artifactEvidence("sha256:9f8e…") }],
    // A background task went silent through every heartbeat and the
    // sidecar's breaker killed it: the fit is harness.v1.ExitReason.STALLED.
    ["think", 1, StepRunStatus.ABORTED, 19, 9, { exit: exit(137, ExitReason.STALLED) }],
  ]),
});

const selecting = mk({
  id: "01M2Z7RUN0FLEET00000000017",
  nodeRef: "steading#17",
  nodeTitle: "Cost buckets: tokens by day on the project page",
  nodeNumber: 17,
  status: RunStatus.SELECTING,
  createdAtMs: ago(0.5),
  stepRuns: [],
});

const implementing = mk({
  id: "01M2Z7RUN0FLEET00000000011",
  nodeRef: "steading#11",
  nodeTitle: "Inbox: gates, parked and failed runs as one derivation",
  nodeNumber: 11,
  status: RunStatus.RUNNING,
  workerRef: "core/mill-3",
  branch: "mill/steading-11",
  createdAtMs: ago(19),
  stepRuns: build("01M2Z7RUN0FLEET00000000011", [
    ["toolchain", 1, StepRunStatus.CLOSED, 19, 18, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 18, 14, { exit: exit(0), evidence: artifactEvidence("sha256:b1c2…") }],
    ["think", 1, StepRunStatus.CLOSED, 14, 11, { exit: exit(0), evidence: artifactEvidence("sha256:d3e4…") }],
    ["plan", 1, StepRunStatus.CLOSED, 11, 7, { exit: exit(0), evidence: artifactEvidence("sha256:f5a6…") }],
    [
      "review-plan",
      1,
      StepRunStatus.CLOSED,
      7,
      5,
      { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) },
    ],
    [
      "plan-approval",
      1,
      StepRunStatus.CLOSED,
      5,
      5,
      { autoApproved: true, evidence: gateEvidence("01M2Z7RUN0FLEET00000000011") },
    ],
    ["implement", 1, StepRunStatus.RUNNING, 5, undefined],
  ]),
});

const done = mk({
  id: "01M2Z7RUN0FLEET00000000008",
  nodeRef: "steading#8",
  nodeTitle: "Shell: sidebar, health dots, and the assistant rail",
  nodeNumber: 8,
  status: RunStatus.DONE,
  workerRef: "core/mill-2",
  branch: "mill/steading-8",
  createdAtMs: ago(214),
  endedAtMs: ago(131),
  stepRuns: build("01M2Z7RUN0FLEET00000000008", [
    ["toolchain", 1, StepRunStatus.CLOSED, 214, 213, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 213, 207, { exit: exit(0), evidence: artifactEvidence("sha256:1111…") }],
    ["think", 1, StepRunStatus.CLOSED, 207, 201, { exit: exit(0), evidence: artifactEvidence("sha256:2222…") }],
    ["plan", 1, StepRunStatus.CLOSED, 201, 194, { exit: exit(0), evidence: artifactEvidence("sha256:3333…") }],
    [
      "review-plan",
      1,
      StepRunStatus.CLOSED,
      194,
      190,
      { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) },
    ],
    [
      "plan-approval",
      1,
      StepRunStatus.CLOSED,
      190,
      190,
      { autoApproved: true, evidence: gateEvidence("01M2Z7RUN0FLEET00000000008") },
    ],
    ["implement", 1, StepRunStatus.CLOSED, 190, 166, { exit: exit(0), evidence: artifactEvidence("sha256:4444…") }],
    ["simplify", 1, StepRunStatus.CLOSED, 166, 160, { exit: exit(0), evidence: artifactEvidence("sha256:5555…") }],
    ["commit", 1, StepRunStatus.CLOSED, 160, 158, { exit: exit(0), evidence: commitEvidence("3b9d2e1") }],
    ["clean-tree", 1, StepRunStatus.CLOSED, 158, 157.9, { exit: exit(0), evidence: exitEvidence(0) }],
    [
      "pr",
      1,
      StepRunStatus.CLOSED,
      157.9,
      156,
      { exit: exit(0), evidence: urlEvidence("https://github.com/steading-ai/steading/pull/38") },
    ],
    [
      "review",
      1,
      StepRunStatus.CLOSED,
      156,
      147,
      { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) },
    ],
    ["merge", 1, StepRunStatus.CLOSED, 147, 131, { evidence: statusEvidence("merged") }],
  ]),
});

const failed = mk({
  id: "01M2Z7RUN0FLEET00000000010",
  nodeRef: "steading#10",
  nodeTitle: "Paper test: derive.py agrees with rounds.ts",
  nodeNumber: 10,
  status: RunStatus.FAILED,
  workerRef: "core/mill-1",
  branch: "mill/steading-10",
  createdAtMs: ago(96),
  endedAtMs: ago(52),
  stepRuns: build("01M2Z7RUN0FLEET00000000010", [
    ["toolchain", 1, StepRunStatus.CLOSED, 96, 95, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 95, 90, { exit: exit(0), evidence: artifactEvidence("sha256:6666…") }],
    ["think", 1, StepRunStatus.CLOSED, 90, 84, { exit: exit(0), evidence: artifactEvidence("sha256:7777…") }],
    ["plan", 1, StepRunStatus.CLOSED, 84, 77, { exit: exit(0), evidence: artifactEvidence("sha256:8888…") }],
    [
      "review-plan",
      1,
      StepRunStatus.CLOSED,
      77,
      72,
      {
        exit: exit(0),
        evidence: verdictEvidence(VerdictDecision.REVISE, [
          finding("AC-2", FindingSeverity.BLOCKING, "The plan re-implements rounds() in Python by hand instead of reading workload.json."),
        ]),
      },
    ],
    [
      "plan",
      2,
      StepRunStatus.CLOSED,
      72,
      65,
      { feedbackFrom: "0010-05", exit: exit(0), evidence: artifactEvidence("sha256:9999…") },
    ],
    [
      "review-plan",
      2,
      StepRunStatus.CLOSED,
      65,
      60,
      {
        exit: exit(0),
        evidence: verdictEvidence(VerdictDecision.REVISE, [
          finding("AC-2", FindingSeverity.BLOCKING, "Still no shared fixture; the two derivations can drift."),
        ]),
      },
    ],
    [
      "plan",
      3,
      StepRunStatus.CLOSED,
      60,
      55,
      { feedbackFrom: "0010-07", exit: exit(0), evidence: artifactEvidence("sha256:aaaa…") },
    ],
    [
      "review-plan",
      3,
      StepRunStatus.FAILED,
      55,
      52,
      {
        exit: exit(0),
        evidence: verdictEvidence(VerdictDecision.REVISE, [
          finding("AC-2", FindingSeverity.BLOCKING, "Retries exhausted with the fixture still unshared."),
        ]),
      },
    ],
  ]),
});

const mergeGate = mk({
  id: "01M2Z7RUN0FLEET00000000013",
  nodeRef: "steading#13",
  nodeTitle: "Step page: transcript, evidence, cost tabs",
  nodeNumber: 13,
  status: RunStatus.WAITING,
  gateNodeId: "01M2Z6GATE0000000000000021",
  workerRef: "core/mill-1",
  branch: "mill/steading-13",
  createdAtMs: ago(163),
  stepRuns: build("01M2Z7RUN0FLEET00000000013", [
    ["toolchain", 1, StepRunStatus.CLOSED, 163, 162, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 162, 156, { exit: exit(0), evidence: artifactEvidence("sha256:bbbb…") }],
    ["think", 1, StepRunStatus.CLOSED, 156, 150, { exit: exit(0), evidence: artifactEvidence("sha256:cccc…") }],
    ["plan", 1, StepRunStatus.CLOSED, 150, 143, { exit: exit(0), evidence: artifactEvidence("sha256:dddd…") }],
    [
      "review-plan",
      1,
      StepRunStatus.CLOSED,
      143,
      139,
      { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) },
    ],
    [
      "plan-approval",
      1,
      StepRunStatus.CLOSED,
      139,
      139,
      { autoApproved: true, evidence: gateEvidence("01M2Z7RUN0FLEET00000000013") },
    ],
    ["implement", 1, StepRunStatus.CLOSED, 139, 111, { exit: exit(0), evidence: artifactEvidence("sha256:eeee…") }],
    ["simplify", 1, StepRunStatus.CLOSED, 111, 104, { exit: exit(0), evidence: artifactEvidence("sha256:ffff…") }],
    ["commit", 1, StepRunStatus.CLOSED, 104, 102, { exit: exit(0), evidence: commitEvidence("c0ffee1") }],
    ["clean-tree", 1, StepRunStatus.CLOSED, 102, 101.9, { exit: exit(0), evidence: exitEvidence(0) }],
    [
      "pr",
      1,
      StepRunStatus.CLOSED,
      101.9,
      100,
      { exit: exit(0), evidence: urlEvidence("https://github.com/steading-ai/steading/pull/44") },
    ],
    [
      "review",
      1,
      StepRunStatus.CLOSED,
      100,
      91,
      { exit: exit(0), evidence: verdictEvidence(VerdictDecision.APPROVE, []) },
    ],
    ["merge", 1, StepRunStatus.RUNNING, 91, undefined],
  ]),
});

export const fleet: ConsoleRun[] = [runPage, waitingOnPlan, parkedOnRetries, stalledNoWorker, selecting, implementing, mergeGate, failed, done];

export const runs: Record<string, ConsoleRun> = Object.fromEntries([...fleet, ...history].map((r) => [r.run.id, r]));
