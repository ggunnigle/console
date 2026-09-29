// docs/domain-model.md §Usage and cost, over ModelTotals[] alone — the shape
// RunSummary.totals and StepRunDetail.totals both already carry. Dollars are
// computed by the service that holds the tokens, from its own rate table
// (docs/core-principles.md §3): this module only ever reads `usd`/`priced`
// off the wire, never a rate.
import type { ModelTotals } from "@/gen/mill/v1/mill_pb";

export function sumTokens(totals: ModelTotals[]): number {
  return totals.reduce((n, t) => n + Number(t.inputTokens) + Number(t.outputTokens), 0);
}

// Dollars as the service reported them, summed across every priced row;
// undefined when nothing in the slice was priced, so the screen can show a
// dash instead of a fabricated `$0`.
export function sumUsd(totals: ModelTotals[]): number | undefined {
  let n = 0;
  let any = false;
  for (const t of totals) {
    if (t.priced) {
      n += t.usd;
      any = true;
    }
  }
  return any ? n : undefined;
}

export function fmtUsd(n: number | undefined): string {
  if (n === undefined) return "—";
  if (n >= 100) return `$${Math.round(n)}`;
  if (n >= 10) return `$${n.toFixed(1)}`;
  if (n > 0 && n < 0.01) return `$${n.toFixed(3)}`;
  return `$${n.toFixed(2)}`;
}
