// mill.v1.Step's harness settings are a map<string, HarnessSettings>, each a
// free-form google.protobuf.Struct (ADR-003: harness options are opaque to
// the mill). A screen that wants "which model, which effort" for a skill
// step reads the first entry's options as plain JSON rather than a wire
// field, since no such field exists.
import { create } from "@bufbuild/protobuf";
import { StepSchema, type Step, type Workflow } from "@/gen/mill/v1/mill_pb";
import { ExitReason } from "@/gen/harness/v1/harness_pb";

export interface HarnessChoice {
  model?: string;
  effort?: string;
}

// A step run's own workflow step, or a stand-in for one mill ran outside
// the workflow's own list — its internal `select` step run, filed before a
// workflow is chosen (RunStatus.SELECTING), has no entry in workflow.steps.
// The zero-value Step's kind is UNSPECIFIED, which every reader of Step
// already renders as blank rather than throwing.
export function stepOf(workflow: Workflow, stepName: string): Step {
  return workflow.steps.find((w) => w.name === stepName) ?? create(StepSchema, { name: stepName });
}

// A step's exit reason, short form, for the evidence chip.
export const exitReasonLabel: Partial<Record<ExitReason, string>> = {
  [ExitReason.REFUSED]: "refused",
  [ExitReason.POLICY]: "policy",
  [ExitReason.TIMEOUT]: "timeout",
  [ExitReason.CANCELLED]: "cancelled",
  [ExitReason.STALLED]: "stalled",
};

export function harnessChoice(s: Step): HarnessChoice {
  const first = Object.values(s.harness)[0];
  const o = first?.options as Record<string, unknown> | undefined;
  return {
    model: typeof o?.model === "string" ? o.model : undefined,
    effort: typeof o?.effort === "string" ? o.effort : undefined,
  };
}
