import { describe, expect, it } from "vitest";
import { create } from "@bufbuild/protobuf";
import { StepKind, StepSchema, WorkflowSchema } from "@/gen/mill/v1/mill_pb";
import { harnessChoice, stepOf } from "./step";

const workflow = create(WorkflowSchema, {
  steps: [create(StepSchema, { name: "implement", kind: StepKind.SKILL })],
});

describe("stepOf", () => {
  it("finds the step by name in the workflow", () => {
    expect(stepOf(workflow, "implement").kind).toBe(StepKind.SKILL);
  });

  it("stands in for a step run mill made outside the workflow's own list, rather than throwing", () => {
    // mill's own `select` step run, filed before a workflow is chosen
    // (RunStatus.SELECTING), has no entry in workflow.steps.
    const ws = stepOf(workflow, "select");
    expect(ws.name).toBe("select");
    expect(ws.kind).toBe(StepKind.UNSPECIFIED);
    expect(harnessChoice(ws)).toEqual({});
  });
});
