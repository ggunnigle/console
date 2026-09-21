// mill.v1.Step's harness settings are a map<string, HarnessSettings>, each a
// free-form google.protobuf.Struct (ADR-003: harness options are opaque to
// the mill). A screen that wants "which model, which effort" for a skill
// step reads the first entry's options as plain JSON rather than a wire
// field, since no such field exists.
import type { Step } from "@/gen/mill/v1/mill_pb";
import { ExitReason } from "@/gen/harness/v1/harness_pb";

export interface HarnessChoice {
  model?: string;
  effort?: string;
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
