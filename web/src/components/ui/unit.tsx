import { createContext, useContext } from "react";
import { Link } from "@tanstack/react-router";
import type { StepRunDetail } from "@/gen/mill/v1/mill_pb";
import { fmtTokens, fmtUsd, sumTokens, sumUsd } from "@/domain/rounds";
import { cn } from "./cn";

// What a cost is shown as: the service's dollars, or the tokens behind
// them. One figure at a time keeps a chart legible; the other is a click
// away. The choice is in the URL like any other view state.
export type Unit = "usd" | "tokens";

export const UnitContext = createContext<Unit>("tokens");

export function useUnit() {
  const unit = useContext(UnitContext);
  return {
    unit,
    // One figure for a set of step runs, in the chosen unit.
    of: (steps: StepRunDetail[]) => (unit === "usd" ? fmtUsd(sumUsd(steps)) : fmtTokens(sumTokens(steps))),
    // A raw number for sizing bars.
    num: (steps: StepRunDetail[]) => (unit === "usd" ? (sumUsd(steps) ?? 0) : sumTokens(steps)),
    // The word after a bare number.
    label: unit === "usd" ? "" : "tok",
    fmt: (n: number) => (unit === "usd" ? fmtUsd(n) : fmtTokens(n)),
  };
}

export function UnitSwitch({ unit }: { unit: Unit }) {
  const opts: Array<{ id: Unit; label: string; title: string }> = [
    { id: "usd", label: "$", title: "dollars as mill reports them; filed against mill, the fake stands in" },
    { id: "tokens", label: "tokens", title: "input + output tokens" },
  ];
  return (
    <span role="radiogroup" aria-label="cost unit" className="flex rounded-md border border-border p-0.5 text-xs">
      {opts.map((o) => (
        <Link
          key={o.id}
          to="/runs"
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
