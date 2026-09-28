import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { RunSchema, RunStatus, WorkflowSchema } from "@/gen/mill/v1/mill_pb";
import { NodeSchema, ProjectSchema } from "@/gen/skift/v1/skift_pb";
import type { ConsoleRun } from "@/domain/run";
import { filterCards, type Card } from "./shared";
import type { Filter } from "./Filters";

const workflow = create(WorkflowSchema, {});

function card(id: string, worker: string): Card {
  const run = create(RunSchema, { id, nodeRef: `proj#${id}`, workerRef: worker, status: RunStatus.WAITING, generation: 1n });
  const consoleRun: ConsoleRun = {
    run,
    node: create(NodeSchema, { reference: run.nodeRef }),
    project: create(ProjectSchema, { slug: "proj" }),
    workflow,
    stepRuns: [],
  };
  return { run: consoleRun, e: { attempts: 0, retries: 0, waiting: "a human to answer a gate", need: "person" } };
}

// Every `mill run`/`mill work` process on one e2e host shares a single
// worker_ref, so e2e/runs-index.spec.ts's Scenario 2 can't prove the worker
// filter against three live processes; it's proven here instead, over three
// rows that disagree only in workerRef, exactly like explain.test.ts's own
// hand-filled fixtures.
const cards = [card("1", "a"), card("2", "b"), card("3", "c")];

describe("filterCards", () => {
  it("a worker filter narrows to the one row with that workerRef, needs-a-person chip and all", () => {
    const shown = filterCards(cards, { need: "person", worker: "b" });
    expect(shown.map((c) => c.run.run.workerRef)).toEqual(["b"]);
  });

  it("the needs-a-person chip's count matches the list under a filter narrower than need alone", () => {
    // Mirrors runs.index.tsx's own chip formula: the count is over the
    // filter the page has, with need forced to "person" — not over the
    // unfiltered pool, or the chip and the list disagree once another
    // filter (here, worker) is also active.
    const filter: Filter = { worker: "b" };
    expect(filterCards(cards, { ...filter, need: "person" })).toHaveLength(1);
  });
});
