import { useState } from "react";
import { ChevronRight, ChevronDown, Brain, Wrench, TerminalSquare, HeartPulse, Flag, FlagOff, Bot, GitCommit, Coins, MessageSquareText, Hand } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Fold } from "@/domain/folds";
import { fmtTokens } from "@/domain/rounds";
import { cn } from "@/components/ui/cn";
import { Markdown } from "@/components/ui/Markdown";

export function Transcript({ folds, live }: { folds: Fold[]; live: boolean }) {
  return (
    <div data-testid="transcript" className="flex flex-col gap-1.5">
      {folds.map((f, i) => {
        // A turn is a column on the record, so its boundary is a filter: a
        // divider wherever the turn number changes at the top level.
        const prev = i ? folds[i - 1].a.turn : 0;
        const opens = f.a.turn > 0 && f.a.turn !== prev;
        return (
          <div key={i} className="contents">
            {opens && (
              <div className="mt-1 flex items-center gap-2 text-[10px] uppercase tracking-wide text-faint">
                <span className="w-[62px] shrink-0" />
                turn {f.a.turn}
                <span className="h-px flex-1 bg-border/60" />
              </div>
            )}
            <FoldRow f={f} />
          </div>
        );
      })}
      {live && (
        <div className="mt-2 flex items-center gap-2 text-[11px] text-faint">
          <span className="live-dot size-1.5 rounded-full bg-live" /> streaming · tail from seq {folds.length ? "…" : "1"}
        </div>
      )}
      {!folds.length && <div className="text-xs text-faint">subscribing…</div>}
    </div>
  );
}

function Time({ at, turn }: { at: string; turn?: number }) {
  return (
    <span className="mono w-[62px] shrink-0 pt-[3px] text-[10px] text-faint" title={turn ? `turn ${turn}` : undefined}>
      {new Date(at).toLocaleTimeString([], { hour12: false })}
    </span>
  );
}

function FoldRow({ f, depth = 0 }: { f: Fold; depth?: number }) {
  switch (f.type) {
    case "boundary":
      return (
        <div className="my-1 flex items-center gap-2 text-[11px] text-faint">
          <Time at={f.a.at} />
          {f.body.kind === "attempt_started" ? <Flag className="size-3" /> : <FlagOff className="size-3" />}
          {f.body.kind === "attempt_started" ? (
            <span>
              attempt {f.body.attempt} of <b className="text-muted">{f.body.step}</b> started
              {f.body.skill && <> · skill <span className="mono text-muted">{f.body.skill}</span>{f.body.skill_digest && <span className="mono"> {f.body.skill_digest.slice(0, 14)}</span>}</>}
              {f.body.harness && <> · <span className="mono">{f.body.harness}{typeof f.body.options?.model === "string" && `/${f.body.options.model}`}{typeof f.body.options?.effort === "string" && `/${f.body.options.effort}`}</span></>}
              {f.body.session_name && <> · session <span className="mono text-muted">{f.body.session_name}</span> <span className="mono">{f.body.session_id}</span></>}
            </span>
          ) : (
            <span>
              attempt ended · <b className={f.body.status === "closed" ? "text-ok" : "text-bad"}>{f.body.status}</b>
              {f.body.evidence && <> · evidence <span className="mono text-muted">{f.body.evidence}</span></>}
              {f.body.reason && <> · {f.body.reason}</>}
            </span>
          )}
          <span className="h-px flex-1 bg-border" />
        </div>
      );
    case "prompt":
      return <Collapsible at={f.a.at} icon={MessageSquareText} label="prompt" hint={`${f.text.length} chars · from the mill`} defaultOpen={false} tone="mill">
        <pre className="mono whitespace-pre-wrap text-xs text-muted">{f.text}</pre>
      </Collapsible>;
    case "text":
      if (f.thinking)
        return <Collapsible at={f.a.at} icon={Brain} label="thinking" hint={`${f.text.split(" ").length} words`} defaultOpen={false}>
          <Markdown text={f.text} className="text-xs text-muted italic" />
        </Collapsible>;
      return (
        <div className="flex gap-2">
          <Time at={f.a.at} />
          <Markdown text={f.text} className={cn("flex-1 text-[13px] leading-relaxed", f.streaming && "caret")} />
        </div>
      );
    case "tool":
      return <ToolRow f={f} depth={depth} />;
    case "verb":
      return (
        <Collapsible at={f.a.at} icon={GitCommit} label={f.started.name} hint={f.ended ? (f.ended.result ? `→ ${f.ended.result}` : f.ended.error ?? "") : "running"} tone="workspace" defaultOpen={false} live={!f.ended}>
          <pre className="mono whitespace-pre-wrap text-xs text-muted">{JSON.stringify(f.started.arguments, null, 2)}</pre>
          {f.output.length > 0 && <Output chunks={f.output} />}
        </Collapsible>
      );
    case "check":
      return (
        <div className="flex gap-2">
          <Time at={f.a.at} />
          <div className={cn("flex-1 overflow-hidden rounded-md border bg-bg", f.ended ? "border-border" : "border-live/40")}>
            <div className="flex items-center gap-2 border-b border-border px-2.5 py-1 text-[11px]">
              <TerminalSquare className="size-3 text-muted" />
              <span className="mono text-muted">$ {f.started.command.join(" ")}</span>
              {f.started.contract && <span className="text-faint">expects exit {f.started.contract.exit.join("|")}</span>}
              {f.ended ? (
                <span className={cn("mono ml-auto", f.ended.exit === 0 ? "text-ok" : "text-bad")}>exit {f.ended.exit}{f.endedAt && <span className="text-faint"> · {fmtSpan(f.a.at, f.endedAt)}</span>}</span>
              ) : (
                <span className="live-dot ml-auto text-live">running</span>
              )}
            </div>
            {f.output.length > 0 ? <Output chunks={f.output} /> : <div className="px-2.5 py-1.5 text-[11px] text-faint">{f.ended ? "no output" : "waiting for output…"}</div>}
          </div>
        </div>
      );
    case "gate":
      return (
        <div className="flex gap-2">
          <Time at={f.a.at} />
          <Link to="/projects/$slug/nodes/$number" params={{ slug: f.body.node_ref.split("#")[0], number: f.body.node_ref.split("#")[1] }} className="flex flex-1 items-center gap-2 rounded-md border border-wait/30 bg-wait-soft/30 px-2.5 py-1.5 text-xs hover:border-wait">
            <Hand className="size-3.5 text-wait" />
            <span>gate filed · <span className="mono">{f.body.node_ref}</span> {f.body.title}</span>
          </Link>
        </div>
      );
    case "usage":
      return (
        <div className="flex items-center gap-2 text-[11px] text-faint">
          <Time at={f.a.at} />
          <Coins className="size-3" />
          <span className="mono">{f.body.model}</span> in {fmtTokens(f.body.input_tokens)} · out {fmtTokens(f.body.output_tokens)} · cache {fmtTokens(f.body.cache_read_tokens)}
        </div>
      );
    case "heartbeat":
      return (
        <div className="flex gap-2">
          <Time at={f.a.at} />
          <div className="flex flex-1 items-center gap-2 rounded-md border border-live/30 bg-live-soft/40 px-2.5 py-1.5 text-xs">
            <HeartPulse className="size-3.5 text-live" />
            <span>heartbeat <span className="mono">{f.body.strike}/{f.body.strikes}</span> · silent for {Math.round(f.body.waiting_seconds / 60)}m</span>
            <span className="mono truncate text-faint">{f.body.tasks.join(", ")}</span>
          </div>
        </div>
      );
    case "stderr":
      return <div className="flex gap-2"><Time at={f.a.at} /><pre className="mono flex-1 text-xs text-bad">{f.text}</pre></div>;
  }
}

function ToolRow({ f, depth }: { f: Extract<Fold, { type: "tool" }>; depth: number }) {
  const isAgent = f.call.name === "Agent";
  const [open, setOpen] = useState(isAgent);
  const pending = !f.result;
  const summary = summarize(f.call.name, f.call.arguments);
  return (
    <div className="flex gap-2">
      <Time at={f.a.at} />
      <div className={cn("flex-1 overflow-hidden rounded-md border", f.result?.is_error ? "border-bad/40" : pending ? "border-live/40" : "border-border", "bg-surface")}>
        <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-surface-2">
          {open ? <ChevronDown className="size-3 text-faint" /> : <ChevronRight className="size-3 text-faint" />}
          {isAgent ? <Bot className="size-3.5 text-wait" /> : <Wrench className="size-3.5 text-muted" />}
          <span className="font-medium">{f.call.name}</span>
          <span className="mono truncate text-muted">{summary}</span>
          <span className="ml-auto shrink-0 text-[10px] text-faint">
            {pending ? <span className="live-dot text-live">running</span> : f.result?.is_error ? <span className="text-bad">error</span> : `${f.result!.content.length} b`}
          </span>
        </button>
        {open && (
          <div className="border-t border-border">
            <details className="group px-2.5 py-1 text-[11px]">
              <summary className="cursor-pointer text-faint">arguments</summary>
              <pre className="mono mt-1 whitespace-pre-wrap text-muted">{JSON.stringify(f.call.arguments, null, 2)}</pre>
            </details>
            {f.children.length > 0 && (
              <div className="ml-4 border-l border-wait/40 py-1.5 pl-3">
                <div className="mb-1 text-[10px] uppercase tracking-wide text-wait">subagent</div>
                <div className="flex flex-col gap-1.5">{f.children.map((c, i) => <FoldRow key={i} f={c} depth={depth + 1} />)}</div>
              </div>
            )}
            {f.result && (
              <pre className={cn("mono max-h-72 overflow-auto border-t border-border px-2.5 py-2 text-xs", f.result.is_error ? "text-bad" : "text-muted")}>{f.result.content}</pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Output chunks as the stream produced them; stderr in red, in arrival order.
function Output({ chunks }: { chunks: { stream: "stdout" | "stderr"; data: string }[] }) {
  return (
    <pre className="mono max-h-64 overflow-auto border-t border-border px-2.5 py-2 text-xs">
      {chunks.map((c, i) => <span key={i} className={c.stream === "stderr" ? "text-bad" : "text-muted"}>{c.data}</span>)}
    </pre>
  );
}

function fmtSpan(a: string, b: string): string {
  const s = Math.round((Date.parse(b) - Date.parse(a)) / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${(s % 60).toString().padStart(2, "0")}s`;
}

function summarize(name: string, args: Record<string, unknown>): string {
  if (typeof args.command === "string") return args.command;
  if (typeof args.file_path === "string") return args.file_path;
  if (typeof args.pattern === "string") return `/${args.pattern}/ ${args.path ?? ""}`;
  if (typeof args.description === "string") return args.description;
  return Object.keys(args).join(", ");
}

function Collapsible({ at, icon: Icon, label, hint, defaultOpen, tone, live, children }: { at: string; icon: typeof Brain; label: string; hint?: string; defaultOpen: boolean; tone?: "mill" | "workspace"; live?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="flex gap-2">
      <Time at={at} />
      <div className="flex-1">
        <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 text-[11px] text-faint hover:text-text">
          {open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
          <Icon className={cn("size-3", tone === "workspace" ? "text-accent" : tone === "mill" ? "text-wait" : "")} />
          <span className="font-medium text-muted">{label}</span>
          {hint && <span className={cn("mono", live && "live-dot text-live")}>{hint}</span>}
          {tone && <span className="rounded-sm border border-border px-1 text-[9px] uppercase">{tone}</span>}
        </button>
        {open && <div className="mt-1 rounded-md border border-border bg-bg px-2.5 py-2">{children}</div>}
      </div>
    </div>
  );
}
