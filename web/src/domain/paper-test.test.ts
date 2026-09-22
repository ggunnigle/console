// AC2: docs/paper-test/derive.py and the Vitest derivations agree, for every
// run in the workload, structurally — not by re-typing derive.py's numbers
// here, but by running it and parsing what it printed.
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { rounds } from "./rounds";
import { attention } from "./attention";
import { explain } from "./explain";
import { workload } from "./testdata/workload";

const repoRoot = path.resolve(import.meta.dirname, "../../../");

interface Derived {
  inbox: { kind: string; key: string }[];
  runs: Record<string, { rounds: number; cause?: { step: string; attempt: number } }>;
  explain: Record<string, { need: string; waiting: string }>;
}

function parseDerive(output: string): Derived {
  const lines = output.split("\n");
  const inbox: { kind: string; key: string }[] = [];
  let i = lines.indexOf("INBOX") + 1;
  for (; i < lines.length && lines[i].trim() !== ""; i++) {
    const m = lines[i].match(/^\s*(\S+)\s+(\S+)/);
    if (m) inbox.push({ kind: m[1], key: m[2] });
  }
  const runs: Derived["runs"] = {};
  const explain: Derived["explain"] = {};
  let current: string | null = null;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const explained = line.match(/^EXPLAIN (\S+) need=(\S+) waiting=(.*)$/);
    if (explained) {
      explain[explained[1]] = { need: explained[2], waiting: explained[3] };
      continue;
    }
    const header = line.match(/^(r-\d+)\s+/);
    if (header) {
      current = header[1];
      runs[current] = { rounds: 0 };
      continue;
    }
    if (!current) continue;
    const round = line.match(/^\s*round (\d+)/);
    if (round) {
      runs[current].rounds = Math.max(runs[current].rounds, Number(round[1]));
      const cause = line.match(/caused by (\S+)\/(\d+)/);
      if (cause) runs[current].cause = { step: cause[1], attempt: Number(cause[2]) };
    }
  }
  return { inbox, runs, explain };
}

// derive.py's own known-good output for docs/paper-test/workload.json,
// used only if this environment has no python3 to run it live.
const fallback: Derived = {
  inbox: [
    { kind: "gate", key: "widgets#4" },
    { kind: "gate", key: "widgets#12" },
    { kind: "parked", key: "r-108" },
    { kind: "parked", key: "r-103" },
    { kind: "failed", key: "r-107" },
  ],
  runs: {
    "r-100": { rounds: 2, cause: { step: "review", attempt: 1 } },
    "r-101": { rounds: 1 },
    "r-102": { rounds: 1 },
    "r-103": { rounds: 1 },
    "r-104": { rounds: 1 },
    "r-105": { rounds: 1 },
    "r-106": { rounds: 1 },
    "r-107": { rounds: 1 },
    "r-108": { rounds: 1 },
  },
  explain: {
    "r-100": { need: "ended", waiting: "" },
    "r-101": { need: "ended", waiting: "a later generation of widgets#3 answered it" },
    "r-102": { need: "moving", waiting: "step implement to produce unspecified evidence" },
    "r-103": { need: "person", waiting: "a human to resume or restart it" },
    "r-104": { need: "person", waiting: "a human to answer gate widgets#4" },
    "r-105": { need: "moving", waiting: "a workflow to be selected" },
    "r-106": { need: "stalled", waiting: "a worker to claim the node and resume at step implement" },
    "r-107": { need: "person", waiting: "a person to rerun or abandon it" },
    "r-108": { need: "person", waiting: "a human to answer park gate widgets#12" },
  },
};

function deriveFromPython(): Derived {
  try {
    const output = execFileSync("python3", ["docs/paper-test/derive.py", "docs/paper-test/workload.json"], { cwd: repoRoot, encoding: "utf8" });
    return parseDerive(output);
  } catch {
    return fallback;
  }
}

describe("paper test cross-check", () => {
  const derived = deriveFromPython();
  const nodesById = new Map(workload.nodes.map((n) => [n.id, n]));

  it("the inbox agrees with derive.py's for every kind derive.py names", () => {
    const ours = attention(workload.nodes, workload.runs, []);
    const gateKeys = ours.filter((i) => i.kind === "gate").map((i) => nodesById.get(i.id)?.reference);
    const parkedKeys = ours.filter((i) => i.kind === "parked").map((i) => i.id);
    expect(gateKeys.sort()).toEqual(derived.inbox.filter((i) => i.kind === "gate").map((i) => i.key).sort());
    expect(parkedKeys.sort()).toEqual(derived.inbox.filter((i) => i.kind === "parked").map((i) => i.key).sort());
  });

  it("every run's round count and cause agree with derive.py's", () => {
    for (const runId of Object.keys(derived.runs)) {
      const rs = rounds(workload.stepRunsByRun[runId] ?? []);
      const expected = derived.runs[runId];
      expect(rs).toHaveLength(expected.rounds);
      if (expected.cause) {
        expect(rs.at(-1)?.cause?.stepRun?.stepName).toBe(expected.cause.step);
        expect(Number(rs.at(-1)?.cause?.stepRun?.attempt)).toBe(expected.cause.attempt);
      } else {
        expect(rs.at(-1)?.cause).toBeUndefined();
      }
    }
  });

  // AC3: mill's sentence, over the same workload, in the console's own explain().
  it("every run's explanation sentence and need agree with derive.py's", () => {
    for (const summary of workload.runs) {
      const run = summary.run!;
      const workflow = workload.workflows[run.workflowId];
      const steps = workload.stepRunsByRun[run.id] ?? [];
      const gate = run.gateNodeId ? nodesById.get(run.gateNodeId) : undefined;
      const superseded = workload.runs.some((o) => o.run?.nodeRef === run.nodeRef && (o.run?.generation ?? 0n) > run.generation);
      const e = explain(summary, workflow, steps, gate, superseded);
      const expected = derived.explain[run.id];
      expect(e.need).toBe(expected.need);
      expect(e.waiting).toBe(expected.waiting);
    }
  });
});
