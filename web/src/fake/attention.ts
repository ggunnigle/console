// What dagger and mill would hand the inbox: the gate nodes with their
// bodies (dagger's GetNode), one failed run whose node mill held, and the
// findings Status carries. The titles of the gates the fleet's runs wait on
// live in fleet.ts; this file adds the ask behind each, because the body
// is what a person reads before answering.
import { create } from "@bufbuild/protobuf";
import { RunStatus, StepRunStatus } from "@/gen/mill/v1/mill_pb";
import { ExitReason } from "@/gen/harness/v1/harness_pb";
import { type Hold, type Node, NodeSchema, AssigneeKind } from "@/gen/dagger/v1/dagger_pb";
import { UndecodableWorkflowSchema } from "@/gen/mill/v1/store_pb";
import type { GateBundle } from "@/domain/gate";
import type { Finding } from "@/domain/attention";
import type { ConsoleRun } from "@/domain/run";
import { PROJECT } from "./scripted-run";
import { ago, build, mk } from "./synth";
import { artifactEvidence, exit, exitEvidence, hold, node, project } from "./build";

const DAGGER_PROJECT = project({ id: "proj-dagger", slug: "dagger", title: "Dagger" });

// Parents give the gate a place in the tree; dagger.v1.Node carries a
// parent_id but not the parent's own title, so a real read fetches it
// separately. Standalone Node records here, unrelated to any run's node.
const runPageEpic = node({
  id: "01M2Z6NODE0000000000000001",
  number: 1,
  projectId: PROJECT.id,
  title: "The run page reads the wire",
  reference: "steading#1",
  createdAtMs: ago(1440 * 6),
});

const floorEpic = node({
  id: "01M2Z6NODEPARENT000000012",
  number: 12,
  projectId: PROJECT.id,
  title: "The floor reads the wire, live",
  reference: "steading#12",
  createdAtMs: ago(1440 * 3),
});

export const gates: GateBundle[] = [
  {
    node: node({
      id: "01M2Z6GATE0000000000000021",
      number: 21,
      projectId: PROJECT.id,
      title: "Merge steading#11 (PR #44)",
      assigneeKind: AssigneeKind.USER,
      reference: "steading#21",
      createdAtMs: ago(91),
      body: `The review approved [PR #44](https://github.com/steading-ai/steading/pull/44) with no blocking findings, and the tier is \`feature\`, which does not auto-merge.

**Review verdict** — approve, 0 blocking, 1 note

> AC-1: stepper glyphs for gate and preparatory steps are the same shape. Not blocking; filed as a follow-up.

**Checks** — \`clean-tree\` exit 0 · CI green on \`c0ffee1\`

Completing this gate merges the PR and closes the run. Denying it fails the run and leaves the branch.`,
    }),
    project: PROJECT,
    parent: runPageEpic,
    filedBy: "core/mill-1",
  },
  {
    node: node({
      id: "01M2Z6GATE0000000000000019",
      number: 19,
      projectId: PROJECT.id,
      title: "clean-tree failed 3 times on steading#9: keep going?",
      assigneeKind: AssigneeKind.USER,
      reference: "steading#19",
      createdAtMs: ago(79),
      body: `The circuit breaker tripped at \`clean-tree\`. Every attempt since a person was last asked:

| step | attempt | exit | last lines |
|---|---|---|---|
| commit | 1 | 0 | \`7e91f03 feat(web): watch hook subscribes before fetch\` |
| clean-tree | 1 | 1 | \` M web/src/gen/mill/v1/store_pb.ts\` |
| clean-tree | 2 | 1 | \` M web/src/gen/mill/v1/store_pb.ts\` |
| clean-tree | 3 | 1 | \` M web/src/gen/mill/v1/store_pb.ts\` |

The tree is dirty after commit because the session regenerated \`store_pb.ts\` from a newer pin than the one committed. The last findings are a comment on steading#9.

**Resume** continues at \`clean-tree\` with attempts reset. **Restart** begins a new generation from \`toolchain\`.`,
    }),
    project: PROJECT,
    parent: runPageEpic,
    filedBy: "core/mill-1",
  },
  {
    node: node({
      id: "01M2Z6GATE0000000000000015",
      number: 15,
      projectId: PROJECT.id,
      title: "Approve the plan for the runs index",
      assigneeKind: AssigneeKind.USER,
      reference: "steading#15",
      createdAtMs: ago(19),
      body: `The plan is at \`docs/plans/2026-09-20-runs-index.md\` on branch \`mill/steading-14\`; the reviewer approved it with no findings.

## Plan

1. \`web/src/domain/need.ts\`: derive \`need\` from \`Status\`'s run and the workflow, tested against the paper test's nine runs.
2. \`RunsFeed\` and \`RunsTable\` read the derivation; the feed groups by need, the table sorts by it.
3. \`?need=person\` filters both; the chip counts over the same pool.
4. Playwright: the scripted run moves from *moving* to *needs a person* when the harness files a gate, with no reload.

Completing this gate continues the run at \`implement\`. Denying it fails the run.`,
    }),
    project: PROJECT,
    parent: floorEpic,
    filedBy: "core/mill-2",
  },
  {
    node: node({
      id: "01M2Z6GATE00000000000DG007",
      number: 7,
      projectId: DAGGER_PROJECT.id,
      title: "Which push service does the console register with?",
      assigneeKind: AssigneeKind.USER,
      reference: "dagger#7",
      createdAtMs: ago(1440 * 2 + 30),
      body: `Filing this before decomposing the notification epic. Web Push on iOS needs the page installed to the home screen and a VAPID key pair the sender holds. Two places the subscriptions could live:

- the steading binary's config directory, beside its TLS state
- mill, as a notify command like \`contrib/notify/thicket-send.sh\`

Which one, or neither and the tray app only? Complete with the answer and I will file the nodes under it.`,
    }),
    project: DAGGER_PROJECT,
    filedBy: "agent/claude-code",
  },
];

export const gateById: Record<string, GateBundle> = Object.fromEntries(gates.map((g) => [g.node.id, g]));

// The hold mill placed on steading#18 after the sandbox that ran `think`
// disappeared out from under it: the wire has no better ExitReason than
// UNSPECIFIED for "the machine is gone" (harness.v1.ExitReason names
// REFUSED/POLICY/TIMEOUT/CANCELLED/STALLED, none of them this), so the
// narrative lives where the wire actually carries free text — dagger.v1.
// Hold.reason — rather than on ProcessExit.reason, which is the enum.
const lostSandboxHold: Hold = hold("core/mill-2", "lost sandbox: machine mill-2/steading-18 not found", ago(287));

const lostSandboxBase: ConsoleRun = mk({
  id: "01M2Z7RUN0FLEET00000000018",
  nodeRef: "steading#18",
  nodeTitle: "The watch hook reads WatchRuns instead of polling Status",
  nodeNumber: 18,
  status: RunStatus.FAILED,
  workerRef: "core/mill-2",
  branch: "mill/steading-18",
  createdAtMs: ago(311),
  endedAtMs: ago(287),
  stepRuns: build("01M2Z7RUN0FLEET00000000018", [
    ["toolchain", 1, StepRunStatus.CLOSED, 311, 310, { exit: exit(0), evidence: exitEvidence(0) }],
    ["gather-context", 1, StepRunStatus.CLOSED, 310, 304, { exit: exit(0), evidence: artifactEvidence("sha256:5e5e…") }],
    ["think", 1, StepRunStatus.ABORTED, 304, 287, { exit: exit(137, ExitReason.UNSPECIFIED) }],
  ]),
});

// A run that failed outside the loop: the sandbox was lost, and mill held
// the node so the next claim does not walk into the same failure. The
// person clears the hold after the rerun, or the rerun clears it.
export const lostSandbox: ConsoleRun = {
  ...lostSandboxBase,
  node: create(NodeSchema, { ...lostSandboxBase.node, hold: lostSandboxHold, held: true }),
};

export const holds: Record<string, Hold> = {
  "steading#18": lostSandboxHold,
};

// StatusResponse.findings: what mill could not decode when it last loaded
// workflows. An item until the next Status does not carry it. mill.v1.
// UndecodableWorkflow carries workflow_id/field/detail and no timestamp of
// its own (Status is a snapshot); `since` is tracked apart from the wire
// message, as domain/attention.ts's Finding composite says.
export const findings: Finding[] = [
  {
    finding: create(UndecodableWorkflowSchema, {
      workflowId: "workflows/hotfix.yaml@3f1a9c2",
      field: "",
      detail: "step `merge` closes on `status` evidence but no earlier step produces a `url`; a run of this workflow parks at `pr`",
    }),
    since: ago(1440 + 12),
  },
];
