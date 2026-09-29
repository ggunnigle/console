import { createContext, useContext } from "react";
import { Link } from "@tanstack/react-router";
import type { ModelTotals, StepRunDetail } from "@/gen/mill/v1/mill_pb";
import { fmtTokens, fmtUsd } from "@/domain/rounds";
import { sumTokens as sumTokensOfTotals, sumUsd as sumUsdOfTotals } from "@/domain/cost";
import { cn } from "./cn";

// What a cost is shown as: the service's dollars, or the tokens behind
// them. One figure at a time keeps a chart legible; the other is a click
// away. The choice is in the URL like any other view state.
export type Unit = "usd" | "tokens";

export const UnitContext = createContext<Unit>("tokens");

export function useUnit() {
  const unit = useContext(UnitContext);
  const ofTotals = (totals: ModelTotals[]) => (unit === "usd" ? fmtUsd(sumUsdOfTotals(totals)) : fmtTokens(sumTokensOfTotals(totals)));
  // "no dollar figure on this total" when usd is selected and nothing in
  // the totals was priced — undefined otherwise, so a caller can fall back
  // to its own title. Kept apart from `of`/`ofTotals`, which must keep
  // returning a plain string for the plain-string `title="..."` template
  // literals that already call them (e.g. RunsHistory.tsx).
  const hintOfTotals = (totals: ModelTotals[]) => (unit === "usd" && sumUsdOfTotals(totals) === undefined ? "no dollar figure on this total" : undefined);
  return {
    unit,
    // One figure for a set of step runs, in the chosen unit.
    of: (steps: StepRunDetail[]) => ofTotals(steps.flatMap((s) => s.totals)),
    // The same figure straight off a RunSummary's own totals, when there is
    // no per-step-run array to sum (RunSummary carries totals, not steps).
    ofTotals,
    hint: (steps: StepRunDetail[]) => hintOfTotals(steps.flatMap((s) => s.totals)),
    hintOfTotals,
    // A raw number for sizing bars.
    num: (steps: StepRunDetail[]) => (unit === "usd" ? (sumUsdOfTotals(steps.flatMap((s) => s.totals)) ?? 0) : sumTokensOfTotals(steps.flatMap((s) => s.totals))),
    // The word after a bare number.
    label: unit === "usd" ? "" : "tok",
    fmt: (n: number) => (unit === "usd" ? fmtUsd(n) : fmtTokens(n)),
  };
}

export function UnitSwitch({ unit }: { unit: Unit }) {
  const opts: Array<{ id: Unit; label: string; title: string }> = [
    { id: "usd", label: "$", title: "dollars as mill reports them, from its own rate table" },
    { id: "tokens", label: "tokens", title: "input + output tokens" },
  ];
  return (
    <span role="radiogroup" aria-label="cost unit" className="flex rounded-md border border-border p-0.5 text-xs">
      {opts.map((o) => (
        <Link
          key={o.id}
          to="."
          search={(prev) => ({ ...prev, unit: o.id === "tokens" ? undefined : o.id })}
          role="radio"
          aria-checked={unit === o.id}
          title={o.title}
          className={cn("mono rounded-sm px-2 py-0.5", unit === o.id ? "bg-surface-3 text-text" : "text-muted hover:text-text")}
        >
          {o.label}
        </Link>
      ))}
    </span>
  );
}
