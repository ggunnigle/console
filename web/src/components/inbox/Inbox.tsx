import { useEffect, useLayoutEffect, useRef } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import type { Item } from "@/domain/attention";
import { kindOrder, kindLabel, kindRule } from "@/domain/attention";
import { KindGlyph, Subject, Behind, Ask, Taps, Consequences, HoldBadge, age } from "./shared";
import { Thread, Composer, useThread } from "./Thread";
import { cn } from "@/components/ui/cn";

// One design at two widths. Wide: the list of subjects beside the selected
// ask, like mail. Narrow: the list, or, with `?item=`, the ask at full
// width with the answer box as the bottom bar and swipe to the next. The
// URL is the selection in both, so a notification lands on the item.
export function Inbox({ items, selected }: { items: Item[]; selected?: string }) {
  const navigate = useNavigate();
  const idx = items.findIndex((i) => i.id === selected);
  const item = idx >= 0 ? items[idx] : undefined;
  const go = (i: number) => {
    const next = items[Math.min(items.length - 1, Math.max(0, i))];
    if (next && next.id !== selected) void navigate({ to: "/inbox", search: { item: next.id } });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      if (e.key === "j" || e.key === "ArrowDown") go(idx < 0 ? 0 : idx + 1);
      if (e.key === "k" || e.key === "ArrowUp") go(idx < 0 ? 0 : idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div className="flex min-h-0 flex-1">
      <List items={items} selected={selected} className={cn("w-full md:w-80 lg:w-96", item && "hidden md:block")} />
      <section className={cn("flex min-w-0 flex-1 flex-col", !item && "hidden md:flex")}>
        {!item && <p className="p-8 text-center text-sm text-faint">select an item to read the ask</p>}
        {item && <Detail item={item} idx={idx} total={items.length} go={go} />}
      </section>
    </div>
  );
}

function List({ items, selected, className }: { items: Item[]; selected?: string; className?: string }) {
  return (
    <aside className={cn("shrink-0 overflow-y-auto border-r border-border", className)}>
      {kindOrder.map((kind) => {
        const rows = items.filter((i) => i.kind === kind);
        if (!rows.length) return null;
        return (
          <section key={kind}>
            <h2 className="sticky top-0 bg-bg/95 px-3 pt-3 pb-1 text-[10px] font-medium uppercase tracking-wide text-faint backdrop-blur" title={kindRule[kind]}>
              {kindLabel[kind]} <span className="mono">{rows.length}</span>
            </h2>
            {rows.map((i) => (
              <Link
                key={i.id}
                to="/inbox"
                search={{ item: i.id }}
                className={cn("flex items-start gap-2.5 border-l-2 px-3 py-2.5 hover:bg-surface md:py-2", i.id === selected ? "border-accent bg-surface" : "border-transparent")}
              >
                <KindGlyph kind={i.kind} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="mono text-xs text-accent">{i.reference}</span>
                    <span className="ml-auto shrink-0 text-[11px] text-faint">{age(i.since)}</span>
                  </div>
                  <div className="truncate text-sm">{i.title}</div>
                  {i.e?.step && <div className="truncate text-[11px] text-faint">at {i.e.step.name}{i.parent ? ` · ${i.parent.title}` : ""}</div>}
                </div>
              </Link>
            ))}
          </section>
        );
      })}
    </aside>
  );
}

// Swipe between items on a touch screen. The gesture has to start away
// from the screen's edge (that is the browser's back swipe), move mostly
// sideways, and not begin inside something that scrolls sideways itself,
// like the table in a park gate's body. The arrows and the dots stay the
// reliable path; this is a convenience on top of the URL.
function useSwipe(onSwipe: (dir: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number; scrollable: boolean } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      const edge = t.clientX < 24 || t.clientX > window.innerWidth - 24;
      let el = e.target as HTMLElement | null, scrollable = false;
      while (el && !scrollable) { scrollable = el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible"; el = el.parentElement; }
      start.current = edge ? null : { x: t.clientX, y: t.clientY, scrollable };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current; start.current = null;
      if (!s || s.scrollable) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 2) onSwipe(dx < 0 ? 1 : -1);
    },
  };
}

function Detail({ item, idx, total, go }: { item: Item; idx: number; total: number; go: (i: number) => void }) {
  const swipe = useSwipe((dir) => go(idx + dir));
  const thread = useThread(item);
  // Land at the bottom on every selection: the newest turn is the state of
  // the conversation, and the person catches up from there. A thread that
  // fits on the screen lands at the top anyway, since there is nowhere
  // lower to go.
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [item.id, thread.turns.length]);
  return (
    <>
      {/* Narrow: position and arrows. Wide: the list is the position. */}
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted md:hidden">
        <Link to="/inbox" search={{}} className="flex items-center gap-1 rounded-sm p-1 hover:bg-surface-2" aria-label="back to the list"><ArrowLeft className="size-4" /></Link>
        <span className="mono">{idx + 1} of {total}</span>
        <span className="ml-auto flex items-center gap-1">
          <button onClick={() => go(idx - 1)} disabled={idx === 0} className="rounded-sm p-1 hover:bg-surface-2 disabled:opacity-30" aria-label="previous"><ChevronLeft className="size-4" /></button>
          <button onClick={() => go(idx + 1)} disabled={idx === total - 1} className="rounded-sm p-1 hover:bg-surface-2 disabled:opacity-30" aria-label="next"><ChevronRight className="size-4" /></button>
        </span>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto" {...swipe}>
        <div className="mx-auto max-w-3xl px-4 py-4 md:px-6 md:py-6">
          <div className="flex items-start gap-2.5">
            <KindGlyph kind={item.kind} className="mt-1" />
            <div className="min-w-0 flex-1">
              <Subject item={item} className="text-base" />
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-faint">
                <span>{age(item.since)} ago</span>
                {item.filed_by && <span>· asked by <span className="mono">{item.filed_by}</span></span>}
                <HoldBadge item={item} />
                <span className="basis-full text-faint/80">{kindRule[item.kind]}</span>
              </div>
            </div>
          </div>
          <Behind item={item} className="mt-4 rounded-md border border-border bg-surface p-3" />
          <Ask item={item} className="mt-4" />
          <Thread item={item} thread={thread} className="mt-6 border-t border-border pt-4" />
          {/* The decision last: the page lands at the bottom, so the thing to
              press is the first thing seen and the thread is read upward. */}
          {item.verbs.length > 0 && (
            <div className="mt-5 rounded-md border border-border bg-surface p-3">
              <Consequences item={item} />
              <Taps item={item} className="mt-3" />
            </div>
          )}
          <Composer item={item} thread={thread} className="mt-3 hidden md:flex" />
        </div>
      </div>
      {item.kind !== "finding" && (
        <div className="border-t border-border bg-surface px-3 py-2 pr-20 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
          <Composer item={item} thread={thread} phone />
        </div>
      )}
    </>
  );
}
