// What dagger and mill would hand the inbox: the gate nodes with their
// bodies (dagger's GetNode), one failed run whose node mill held, and the
// findings Status carries. The titles of the gates the fleet's runs wait on
// live in fleet.ts; this file adds the ask behind each, because the body
// is what a person reads before answering.
import type { Run } from "./types";
import { ago, build, mk } from "./synth";

export interface GateNode {
  id: string;
  reference: string;
  title: string;
  body: string;
  project_slug: string;
  number: number;
  // The epic the gate sits under, when it does.
  parent?: { reference: string; title: string };
  // Who filed it: a mill worker on a run's behalf, or an agent asking on
  // its own. Dagger records the principal; the console shows it.
  filed_by: string;
  created_at: string;
  // Dagger's hold on the node, if a principal placed one.
  hold?: { by: string; reason: string; at: string };
}

export const gates: GateNode[] = [
  {
    id: "01M2Z6GATE0000000000000021",
    reference: "steading#21",
    title: "Merge steading#11 (PR #44)",
    project_slug: "steading",
    number: 21,
    parent: { reference: "steading#1", title: "The run page reads the wire" },
    filed_by: "core/mill-1",
    created_at: ago(91),
    body: `The review approved [PR #44](https://github.com/steading-ai/steading/pull/44) with no blocking findings, and the tier is \`feature\`, which does not auto-merge.

**Review verdict** — approve, 0 blocking, 1 note

> AC-1: stepper glyphs for gate and preparatory steps are the same shape. Not blocking; filed as a follow-up.

**Checks** — \`clean-tree\` exit 0 · CI green on \`c0ffee1\`

Completing this gate merges the PR and closes the run. Denying it fails the run and leaves the branch.`,
  },
  {
    id: "01M2Z6GATE0000000000000019",
    reference: "steading#19",
    title: "clean-tree failed 3 times on steading#9: keep going?",
    project_slug: "steading",
    number: 19,
    parent: { reference: "steading#1", title: "The run page reads the wire" },
    filed_by: "core/mill-1",
    created_at: ago(79),
    body: `The circuit breaker tripped at \`clean-tree\`. Every attempt since a person was last asked:

| step | attempt | exit | last lines |
|---|---|---|---|
| commit | 1 | 0 | \`7e91f03 feat(web): watch hook subscribes before fetch\` |
| clean-tree | 1 | 1 | \` M web/src/gen/mill/v1/store_pb.ts\` |
| clean-tree | 2 | 1 | \` M web/src/gen/mill/v1/store_pb.ts\` |
| clean-tree | 3 | 1 | \` M web/src/gen/mill/v1/store_pb.ts\` |

The tree is dirty after commit because the session regenerated \`store_pb.ts\` from a newer pin than the one committed. The last findings are a comment on steading#9.

**Resume** continues at \`clean-tree\` with attempts reset. **Restart** begins a new generation from \`toolchain\`.`,
  },
  {
    id: "01M2Z6GATE0000000000000015",
    reference: "steading#15",
    title: "Approve the plan for the runs index",
    project_slug: "steading",
    number: 15,
    parent: { reference: "steading#12", title: "The floor reads the wire, live" },
    filed_by: "core/mill-2",
    created_at: ago(19),
    body: `The plan is at \`docs/plans/2026-09-20-runs-index.md\` on branch \`mill/steading-14\`; the reviewer approved it with no findings.

## Plan

1. \`web/src/domain/need.ts\`: derive \`need\` from \`Status\`'s run and the workflow, tested against the paper test's nine runs.
2. \`RunsFeed\` and \`RunsTable\` read the derivation; the feed groups by need, the table sorts by it.
3. \`?need=person\` filters both; the chip counts over the same pool.
4. Playwright: the scripted run moves from *moving* to *needs a person* when the harness files a gate, with no reload.

Completing this gate continues the run at \`implement\`. Denying it fails the run.`,
  },
  {
    id: "01M2Z6GATE00000000000DG007",
    reference: "dagger#7",
    title: "Which push service does the console register with?",
    project_slug: "dagger",
    number: 7,
    filed_by: "agent/claude-code",
    created_at: ago(1440 * 2 + 30),
    body: `Filing this before decomposing the notification epic. Web Push on iOS needs the page installed to the home screen and a VAPID key pair the sender holds. Two places the subscriptions could live:

- the steading binary's config directory, beside its TLS state
- mill, as a notify command like \`contrib/notify/thicket-send.sh\`

Which one, or neither and the tray app only? Complete with the answer and I will file the nodes under it.`,
  },
];

export const gateById = Object.fromEntries(gates.map((g) => [g.id, g]));

// A run that failed outside the loop: the sandbox was lost, and mill held
// the node so the next claim does not walk into the same failure. The
// person clears the hold after the rerun, or the rerun clears it.
export const lostSandbox: Run = mk({
  id: "01M2Z7RUN0FLEET00000000018",
  node_ref: "steading#18",
  node_title: "The watch hook reads WatchRuns instead of polling Status",
  node_number: 18,
  status: "failed",
  worker_ref: "core/mill-2",
  branch: "mill/steading-18",
  created_at: ago(311),
  ended_at: ago(287),
  step_runs: build("01M2Z7RUN0FLEET00000000018", [
    ["toolchain", 1, "closed", 311, 310, { exit: { status: 0 }, evidence: { kind: "exit", status: 0 } }],
    ["gather-context", 1, "closed", 310, 304, { exit: { status: 0 }, evidence: { kind: "artifact", digest: "sha256:5e5e…" } }],
    ["think", 1, "aborted", 304, 287, { exit: { status: 137, reason: "machine gone: sandbox mill-2/steading-18 not found" } }],
  ]),
});

export const holds: Record<string, { by: string; reason: string; at: string }> = {
  "steading#18": { by: "core/mill-2", reason: "lost sandbox: machine mill-2/steading-18 not found", at: ago(287) },
};

// StatusResponse.findings: what mill could not decode when it last loaded
// workflows. An item until the next Status does not carry it.
export interface Finding {
  id: string;
  workflow: string;
  source: string;
  message: string;
  since: string;
}

export const findings: Finding[] = [
  {
    id: "finding-hotfix",
    workflow: "hotfix",
    source: "workflows/hotfix.yaml@3f1a9c2",
    message: "step `merge` closes on `status` evidence but no earlier step produces a `url`; a run of this workflow parks at `pr`",
    since: ago(1440 + 12),
  },
];
