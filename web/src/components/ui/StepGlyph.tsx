import { Sparkles, TerminalSquare, Hand, Wrench } from "lucide-react";
import type { StepKind } from "@/fake/types";
import { cn } from "./cn";

// Four step-kind glyphs (ADR-005). lucide stands in for the hand-drawn set.
export function StepGlyph({ kind, className }: { kind: StepKind; className?: string }) {
  const c = cn("size-3.5 shrink-0", className);
  switch (kind) {
    case "skill": return <Sparkles className={c} aria-label="skill" />;
    case "check": return <TerminalSquare className={c} aria-label="check" />;
    case "gate": return <Hand className={c} aria-label="gate" />;
    case "preparatory": return <Wrench className={c} aria-label="preparatory" />;
  }
}
