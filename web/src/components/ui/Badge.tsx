import { cn } from "./cn";

export type Tone = "ok" | "live" | "bad" | "wait" | "done" | "muted" | "accent";

const tones: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok border-ok/30",
  live: "bg-live-soft text-live border-live/30",
  bad: "bg-bad-soft text-bad border-bad/30",
  wait: "bg-wait-soft text-wait border-wait/30",
  done: "bg-surface-3 text-done border-border-strong",
  muted: "bg-transparent text-faint border-border",
  accent: "bg-accent-soft text-accent border-accent/30",
};

export function Badge({ tone = "muted", className, children, dot }: { tone?: Tone; className?: string; children: React.ReactNode; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-[1px] text-[11px] font-medium leading-4", tones[tone], className)}>
      {dot && <span className={cn("size-1.5 rounded-full bg-current", tone === "live" && "live-dot")} />}
      {children}
    </span>
  );
}

export function statusTone(status: string): Tone {
  switch (status) {
    case "running": return "live";
    case "closed": case "done": return "ok";
    case "failed": case "aborted": case "abandoned": return "bad";
    case "waiting": case "parked": return "wait";
    case "superseded": return "done";
    default: return "muted";
  }
}
