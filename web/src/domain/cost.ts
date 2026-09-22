// docs/domain-model.md §Usage and cost, over ModelTotals[] alone — the shape
// RunSummary.totals and StepRunDetail.totals both already carry.
import type { ModelTotals } from "@/gen/mill/v1/mill_pb";
import { sumUsd } from "./pricing";

export { sumUsd };

export function sumTokens(totals: ModelTotals[]): number {
  return totals.reduce((n, t) => n + Number(t.inputTokens) + Number(t.outputTokens), 0);
}

export function fmtUsd(n: number | undefined): string {
  if (n === undefined) return "—";
  if (n >= 100) return `$${Math.round(n)}`;
  if (n >= 10) return `$${n.toFixed(1)}`;
  return `$${n.toFixed(2)}`;
}
