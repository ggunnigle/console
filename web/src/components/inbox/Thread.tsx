import { useState } from "react";
import { MessageSquare, SendHorizonal, FileText, Wrench, Loader2, Check } from "lucide-react";
import type { Item } from "@/domain/attention";
import { threads, contexts, type Turn } from "@/fake/threads";
import { Markdown } from "@/components/ui/Markdown";
import { Key, age } from "./shared";
import { cn } from "@/components/ui/cn";

// The thread: thicket's conversation named by the subject node's context
// id (dagger mints one per node; thicket keeps a session per A2A context).
// Steading holds none of it; the page reads it on open, so coming back
// later at the same URL is the same thread, from any device. The person
// says what they think; the agent reads the ask, drafts the result as
// shared state, and completes or drops the gate as the person when told.
//
// The prototype seeds two threads and answers every new turn with the
// interim: there is no thicket on the other end yet, so it hands back the
// key to say to the agent in a terminal.

export function useThread(item: Item) {
  const [turns, setTurns] = useState<Turn[]>(() => threads[item.id] ?? []);
  const [busy, setBusy] = useState(false);
  const send = (text: string) => {
    if (!text.trim() || busy) return;
    setTurns((t) => [...t, { role: "person", text, at: new Date().toISOString() }]);
    setBusy(true);
    window.setTimeout(() => {
      setTurns((t) => [...t, { role: "agent", at: new Date().toISOString(), text: `No thicket on the other end yet. Copy \`${item.reference}\` and say this to the agent in your terminal; the item leaves the inbox when the gate closes.` }]);
      setBusy(false);
    }, 900);
  };
  return { turns, busy, send, context: contexts[item.id] };
}

export function Thread({ item, thread, className }: { item: Item; thread: ReturnType<typeof useThread>; className?: string }) {
  const { turns, busy, context } = thread;
  if (item.kind === "finding") return null;
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-faint">
        <MessageSquare className="size-3.5 text-accent" />
        <span className="font-medium text-muted">thicket</span>
        <span>· acting as <span className="mono">ivy@sunbeam</span></span>
        {context && <span className="mono ml-auto truncate" title="the node's context id names this thread; it resumes here from any device">context {context.slice(0, 8)}…</span>}
      </header>
      {turns.length === 0 && (
        <p className="rounded-md border border-dashed border-border p-3 text-xs text-faint">
          Nothing said yet. The agent has the ask above and both services. Say what you think should happen; it writes the answer and does it as you.
        </p>
      )}
      {turns.map((t, i) => <TurnView key={i} turn={t} />)}
      {busy && <p className="flex items-center gap-1.5 text-xs text-faint"><Loader2 className="size-3 animate-spin" /> thicket is reading</p>}
    </section>
  );
}

function TurnView({ turn }: { turn: Turn }) {
  switch (turn.role) {
    case "person":
      return (
        <div className="flex justify-end">
          <div className="max-w-[85%] rounded-lg bg-accent-soft px-3 py-2 text-sm"><Markdown text={turn.text} /></div>
        </div>
      );
    case "agent":
      return (
        <div className="flex justify-start">
          <div className="max-w-[92%] rounded-lg bg-surface-2 px-3 py-2 text-sm"><Markdown text={turn.text} /></div>
        </div>
      );
    case "draft":
      return (
        <div className="rounded-md border border-wait/40 bg-surface">
          <div className="flex items-center gap-2 border-b border-border px-3 py-1.5 text-xs">
            <FileText className="size-3.5 text-wait" />
            <span className="font-medium">{turn.title}</span>
            <span className="ml-auto text-faint">draft · what the gate completes with</span>
          </div>
          <div className="px-3 py-2 text-sm"><Markdown text={turn.body} /></div>
        </div>
      );
    case "action":
      return (
        <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-3 py-2 text-xs", turn.status === "confirmed" ? "border-ok/40 bg-ok-soft/30" : "border-border bg-surface")}>
          <Wrench className="size-3.5 text-muted" />
          <span className="mono">{turn.verb} {turn.target}</span>
          <span className="text-faint">as <span className="mono">{turn.as}</span></span>
          <span className="ml-auto flex items-center gap-1 text-faint">
            {turn.status === "confirmed" ? <><Check className="size-3 text-ok" /> confirmed by the stream</> : <><Loader2 className="size-3 animate-spin" /> requested · waiting for the stream</>}
          </span>
          <span className="mono basis-full text-[10px] text-faint">request {turn.request_id} · {age(turn.at)} ago</span>
        </div>
      );
  }
}

// The composer: the bottom bar on a phone, below the thread on a desktop.
export function Composer({ item, thread, phone, className }: { item: Item; thread: ReturnType<typeof useThread>; phone?: boolean; className?: string }) {
  const [text, setText] = useState("");
  if (item.kind === "finding") return null;
  const submit = () => { thread.send(text); setText(""); };
  const placeholder = item.kind === "gate" && !item.run
    ? "Tell thicket the answer; it writes it up and completes the gate as you"
    : item.kind === "gate" || item.kind === "parked"
      ? "Say what should happen; thicket writes the note or the reason and acts as you"
      : "Ask thicket why, or say what to do";
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className={cn("flex items-end gap-2", className)}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
        placeholder={placeholder}
        rows={1}
        className={cn("field-sizing-content max-h-32 min-h-10 flex-1 resize-none rounded-md border border-border bg-bg px-3 py-2 text-sm outline-none placeholder:text-faint focus:border-accent", phone && "min-h-11")}
      />
      <button type="submit" disabled={!text.trim() || thread.busy} className="grid size-10 shrink-0 place-items-center rounded-md bg-accent text-white disabled:opacity-40" aria-label="Send"><SendHorizonal className="size-4" /></button>
      {!phone && <span className="sr-only"><Key reference={item.reference} /></span>}
    </form>
  );
}
