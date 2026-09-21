import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Hand, PauseOctagon, XOctagon, Unplug, FileWarning, ArrowUpRight, Copy, Check } from "lucide-react";
import type { Item, ItemKind, Verb } from "@/domain/attention";
import { fmtDuration } from "@/domain/rounds";
import { Markdown } from "@/components/ui/Markdown";
import { Badge } from "@/components/ui/Badge";
import { StepStrip } from "@/components/runs/StepStrip";
import { Where, Meta } from "@/components/runs/shared";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";

export const kindIcon: Record<ItemKind, typeof Hand> = { gate: Hand, parked: PauseOctagon, failed: XOctagon, stalled: Unplug, finding: FileWarning };
export const kindTone: Record<ItemKind, string> = { gate: "text-wait", parked: "text-wait", failed: "text-bad", stalled: "text-bad", finding: "text-muted" };

export function KindGlyph({ kind, className }: { kind: ItemKind; className?: string }) {
  const Icon = kindIcon[kind];
  return <Icon className={cn("size-4 shrink-0", kindTone[kind], className)} aria-label={kind} />;
}

export const age = (since: string) => fmtDuration(NOW - Date.parse(since));

// The item's key, as a person copies it into a terminal: `slug#7`. Today
// the agent that edits nodes is a terminal, so the key is the affordance.
export function Key({ reference, className }: { reference: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard?.writeText(reference).catch(() => {}); setDone(true); window.setTimeout(() => setDone(false), 1200); }}
      className={cn("mono inline-flex items-center gap-1 text-accent hover:underline", className)}
      title="copy the key"
    >
      {reference}
      {done ? <Check className="size-3 text-ok" /> : <Copy className="size-3 text-faint" />}
    </button>
  );
}

// The subject line: what and where. Links to the subject's own page.
export function Subject({ item, className }: { item: Item; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <Key reference={item.reference} />
      <Link to={item.href.to} params={item.href.params ?? {}} className="min-w-0 truncate font-medium text-text hover:underline">{item.title}</Link>
      {item.parent && <span className="text-xs text-faint">in <span className="mono">{item.parent.reference}</span> {item.parent.title}</span>}
    </div>
  );
}

// What is waiting behind the item: the run, where it stopped, what it
// has cost, and the step it continues at once answered.
export function Behind({ item, className }: { item: Item; className?: string }) {
  if (!item.run || !item.e) return null;
  const { run, e } = item;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs", className)}>
      <Link to="/runs/$id" params={{ id: run.id }} className="mono flex items-center gap-1 text-muted hover:text-text">
        run g{run.generation} <ArrowUpRight className="size-3" />
      </Link>
      <StepStrip run={run} />
      <Where run={run} e={e} />
      {item.resumes && <span className="text-faint">then <span className="mono text-text">{item.resumes}</span></span>}
      <Meta run={run} className="ml-auto" />
    </div>
  );
}

export function Ask({ item, className, clamp }: { item: Item; className?: string; clamp?: boolean }) {
  return (
    <div className={cn("text-sm", clamp && "line-clamp-3", className)}>
      <Markdown text={item.ask} />
    </div>
  );
}

// The taps: the verbs the wire takes with no text. A verb is a request;
// the button shows the wait until the stream would confirm it (principle
// 6). The prototype has no stream, so the wait ends on a timer and the item
// stays. A verb that ends something asks for a second press. Verbs that
// need text are not here: the console never composes a result, so they are
// said to the agent in the thread, which writes the reason and acts as you.
export function Taps({ item, phone, className }: { item: Item; phone?: boolean; className?: string }) {
  const [pending, setPending] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const taps = item.verbs.filter((v) => v.text !== "required");
  const said = item.verbs.filter((v) => v.text === "required");
  if (item.verbs.length === 0) return null;
  const press = (v: Verb) => {
    if (v.confirm && confirming !== v.id) { setConfirming(v.id); return; }
    setConfirming(null);
    setPending(v.id);
    window.setTimeout(() => setPending(null), 2500);
  };
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {taps.map((v) => (
          <button
            key={v.id}
            onClick={() => press(v)}
            disabled={pending !== null}
            title={v.does}
            className={cn(
              "rounded-md border font-medium transition-colors disabled:opacity-40",
              phone ? "flex-1 px-4 py-2.5 text-sm" : "px-3 py-1.5 text-sm",
              v.tone === "primary" && "border-accent/60 bg-accent-soft text-text hover:bg-accent/40",
              v.tone === "danger" && (confirming === v.id ? "border-bad bg-bad-soft text-text" : "border-border text-muted hover:border-bad/60 hover:text-bad"),
              v.tone === "neutral" && "border-border text-muted hover:text-text",
            )}
          >
            {pending === v.id ? "requested · waiting for the stream" : confirming === v.id ? `${v.label}? press again` : v.label}
          </button>
        ))}
      </div>
      {said.length > 0 && (
        <p className="text-xs text-faint">
          {said.map((v) => v.label).join(", ")}: {said.length > 1 ? "these need" : "this needs"} a written reason, so say it to thicket below. It writes the reason and does it as you.
        </p>
      )}
    </div>
  );
}

// What each verb does, spelled out beside the buttons where there is room.
export function Consequences({ item, className }: { item: Item; className?: string }) {
  if (item.verbs.length === 0) return null;
  return (
    <dl className={cn("grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs", className)}>
      {item.verbs.map((v) => (
        <div key={v.id} className="contents">
          <dt className={cn("font-medium", v.tone === "danger" ? "text-bad" : "text-text")}>{v.label}</dt>
          <dd className="text-muted">{v.does}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HoldBadge({ item }: { item: Item }) {
  if (!item.hold) return null;
  return <Badge tone="wait" className="normal-case">held by {item.hold.by}</Badge>;
}
