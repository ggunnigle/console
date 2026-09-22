// mill.v1.ModelTotals carries token counts and a source, never a dollar
// figure — pricing is the service's own rate table, applied on top of the
// wire's counts (docs/domain-model.md §Usage). The fake service's stand-in
// rate table lives here, in the console's domain layer, and nowhere in
// web/src/gen.
import type { ModelTotals } from "@/gen/mill/v1/mill_pb";

const rates: Record<string, { in: number; out: number; cache: number }> = {
  "claude-sonnet-5": { in: 3, out: 15, cache: 0.3 },
  "claude-opus-5": { in: 15, out: 75, cache: 1.5 },
};

export function usd(t: ModelTotals): number | undefined {
  const r = rates[t.model];
  if (!r) return undefined;
  return (Number(t.inputTokens) * r.in + Number(t.outputTokens) * r.out + Number(t.cacheReadTokens) * r.cache) / 1_000_000;
}

// Dollars as the service would report them, summed across every row;
// undefined when no row carried a priced model, so the screen can say
// "tokens" instead of "$0".
export function sumUsd(totals: ModelTotals[]): number | undefined {
  let n = 0;
  let any = false;
  for (const t of totals) {
    const u = usd(t);
    if (u !== undefined) {
      n += u;
      any = true;
    }
  }
  return any ? n : undefined;
}
