import { useRef, useEffect, useState } from "react";
import { AssistantRuntimeProvider, ThreadPrimitive, ComposerPrimitive, MessagePrimitive, useLocalRuntime, type ChatModelAdapter } from "@assistant-ui/react";
import { MessageSquare, PanelRightClose, PanelRightOpen, SendHorizonal, ChevronDown, ChevronRight, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { useSubject, systemMessage, type Subject } from "./subject";

// The reserved thicket panel (docs/roadmap.md M4). It is a rail on every
// screen; open, it shows the thread. Each turn is sent with a system
// message describing the screen the operator is on, so "this step" means
// the step in the URL. assistant-ui renders the thread; the adapter is a
// canned script standing in for the A2A client.

function answer(text: string, s: Subject): string {
  const step = s.facts.find((f) => f.startsWith("step "));
  if (/this (step|one|attempt)|what's up|whats up/i.test(text) && step) {
    return `You're on **${step}**.\n\n${
      /review attempt 1/.test(step)
        ? "It returned a *revise* verdict with two blocking findings (AC-2, S-4). A revise closes nothing, so the attempt shows as failed and its verdict is on the node as `review-1.1.md`. It reopened implement → review; that is round 2."
        : /review attempt 2/.test(step)
          ? "It is the live attempt: the reviewer re-reading the diff after implement/2. It backgrounded the Playwright suite and got one heartbeat; the suite finished. It is about to return a verdict."
          : /clean-tree attempt 1/.test(step)
            ? "The check failed on an untracked `.orig` file and stderr told the session so. It was retried in place (attempt 2 passed) with no verdict between them, so it is a retry, not a round."
            : "It closed on its evidence in round " + (step.match(/round (\d)/)?.[1] ?? "?") + "; nothing about it needed a person."
    }`;
  }
  if (/this run|why|again|round|revise/i.test(text))
    return "review/1 returned **revise** with two blocking findings (AC-2, S-4), which reopened `implement` through `review`. That is round 2, and review/2 is running now.\n\nThe clean-tree retry in round 1 is not a round: the check failed on an untracked `.orig` file and passed on its own second attempt.";
  if (/cost|token|spend/i.test(text))
    return "So far: 255k tokens across two sessions — the implement session on sonnet with 94% cache reads, the review session on opus. Round 2 has cost 36k, mostly review/2 re-reading the diff. Dollars are filed against mill; I only have counts.";
  if (/stuck|wait|slow|heartbeat/i.test(text))
    return "review/2 backgrounded the Playwright suite and its turn ended; the harness sent one heartbeat at 3 minutes because the task's output had not grown. Two more silent looks trip the breaker. The suite finished 20 seconds later, so nothing is stuck.";
  return `I can see the ${s.screen} screen and read both services. Ask about what's on it — "what's up with this step?", "why is this run on round 2?", "what has it cost?"`;
}

export function ChatDrawer({ open, onToggle, phone }: { open: boolean; onToggle: () => void; phone?: boolean }) {
  const subject = useSubject();
  const latest = useRef(subject);
  useEffect(() => { latest.current = subject; });

  const [adapter] = useState<ChatModelAdapter>(() => ({
    async *run({ messages }) {
      const last = messages.at(-1);
      const text = last?.content.filter((p) => p.type === "text").map((p) => p.text).join(" ") ?? "";
      const sent = latest.current;
      const full = `<ctx>${systemMessage(sent)}</ctx>` + answer(text, sent);
      let out = "";
      for (const word of full.split(" ")) {
        out += (out ? " " : "") + word;
        yield { content: [{ type: "text", text: out }] };
        await new Promise((r) => setTimeout(r, 22));
      }
    },
  }));
  const runtime = useLocalRuntime(adapter);

  return (
    <aside
      data-testid="chat-drawer"
      className={cn("flex h-full shrink-0 flex-col overflow-hidden border-l border-border bg-surface transition-[width] duration-200", phone ? "w-full" : open ? "w-[360px]" : "w-11")}
    >
      <div className={cn("flex h-11 shrink-0 items-center border-b border-border", open ? cn("justify-between px-3", !phone && "w-[360px]") : "justify-center")}>
        {open && (
          <div className="flex items-center gap-2 text-sm font-medium">
            <MessageSquare className="size-4 text-accent" />
            thicket
            <span className="rounded-sm border border-border px-1 text-[10px] text-faint">reserved · M4</span>
          </div>
        )}
        <button onClick={onToggle} data-testid="toggle-chat" className="rounded-sm p-1 text-faint hover:bg-surface-2 hover:text-text" aria-label={open ? "Collapse assistant" : "Expand assistant"}>
          {phone ? <X className="size-5" /> : open ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
        </button>
      </div>
      {!open && (
        <button onClick={onToggle} className="mt-2 grid place-items-center rounded-sm p-2 text-faint hover:bg-surface-2 hover:text-accent" aria-label="Open assistant" title="Ask thicket about this screen">
          <MessageSquare className="size-4" />
        </button>
      )}
      {open && (
        <>
          <ContextStrip subject={subject} phone={phone} />
          <AssistantRuntimeProvider runtime={runtime}>
            <ThreadPrimitive.Root className={cn("flex min-h-0 flex-1 flex-col", phone ? "w-full" : "w-[360px]")}>
              <ThreadPrimitive.Viewport className="flex-1 overflow-y-auto px-3 py-3">
                <ThreadPrimitive.Empty>
                  <div className="rounded-md border border-dashed border-border p-3 text-xs text-faint">
                    Ask about what you're looking at. Every turn carries the screen above as context, so <em>what's up with this step?</em> means the step in the URL. Browse elsewhere and the context follows.
                  </div>
                </ThreadPrimitive.Empty>
                <ThreadPrimitive.Messages components={{ UserMessage, AssistantMessage }} />
              </ThreadPrimitive.Viewport>
              <ComposerPrimitive.Root className="flex items-end gap-2 border-t border-border p-2">
                <ComposerPrimitive.Input
                  placeholder={`Ask about this ${subject.screen}…`}
                  className="max-h-32 min-h-9 flex-1 resize-none rounded-md border border-border bg-bg px-2.5 py-2 text-sm outline-none placeholder:text-faint focus:border-accent"
                  rows={1}
                />
                <ComposerPrimitive.Send className="grid size-9 place-items-center rounded-md bg-accent text-white disabled:opacity-40" aria-label="Send">
                  <SendHorizonal className="size-4" />
                </ComposerPrimitive.Send>
              </ComposerPrimitive.Root>
            </ThreadPrimitive.Root>
          </AssistantRuntimeProvider>
        </>
      )}
    </aside>
  );
}

function ContextStrip({ subject, phone }: { subject: Subject; phone?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div data-testid="chat-context" className={cn("border-b border-border px-3 py-1.5 text-[11px]", phone ? "w-full" : "w-[360px]")}>
      <button onClick={() => setShow((s) => !s)} className="flex w-full items-center gap-1 text-left text-faint hover:text-text">
        {show ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
        <span className="whitespace-nowrap">looking at <span className="font-medium text-muted">{subject.screen}</span></span>
        <span className="mono min-w-0 flex-1 truncate text-right text-faint">{subject.path}</span>
      </button>
      {show && <pre className="mono mt-1 whitespace-pre-wrap rounded-md bg-bg p-2 text-[10px] text-muted">{systemMessage(subject)}</pre>}
    </div>
  );
}

function UserMessage() {
  return (
    <MessagePrimitive.Root className="mb-3 flex justify-end">
      <div className="max-w-[85%] rounded-lg bg-accent-soft px-3 py-2 text-sm">
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

// The canned reply carries the context it was sent in a <ctx> prefix, which
// renders as a collapsed "context sent" line above the answer.
function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="mb-3 flex justify-start">
      <div className="max-w-[92%] rounded-lg bg-surface-2 px-3 py-2 text-sm">
        <MessagePrimitive.Parts components={{ Text: CtxText }} />
      </div>
    </MessagePrimitive.Root>
  );
}

function CtxText({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  const m = text.match(/^<ctx>([\s\S]*?)<\/ctx>([\s\S]*)$/);
  if (!m) return <span className="whitespace-pre-wrap">{text.replace(/^<ctx>[\s\S]*$/, "…")}</span>;
  return (
    <>
      <button onClick={() => setShow((s) => !s)} className="mb-1 flex items-center gap-1 text-[10px] text-faint hover:text-text">
        {show ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />} context sent
      </button>
      {show && <pre className="mono mb-2 whitespace-pre-wrap rounded-md bg-bg p-2 text-[10px] text-muted">{m[1]}</pre>}
      <span className="whitespace-pre-wrap">{m[2]}</span>
    </>
  );
}
