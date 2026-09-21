import { Sparkles, TerminalSquare, Hand, Wrench } from "lucide-react";
import { StepKind } from "@/gen/mill/v1/mill_pb";
import { cn } from "./cn";

// Four step-kind glyphs (ADR-005). lucide stands in for the hand-drawn set.
export function StepGlyph({ kind, className }: { kind: StepKind; className?: string }) {
  const c = cn("size-3.5 shrink-0", className);
  switch (kind) {
    case StepKind.SKILL: return <Sparkles className={c} aria-label="skill" />;
    case StepKind.CHECK: return <TerminalSquare className={c} aria-label="check" />;
    case StepKind.GATE: return <Hand className={c} aria-label="gate" />;
    case StepKind.PREPARATORY: return <Wrench className={c} aria-label="preparatory" />;
    default: return null;
  }
}
