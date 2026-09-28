import { createFileRoute, Link } from "@tanstack/react-router";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import { buildInbox } from "@/domain/attention";
import { fleet } from "@/fake/sample-runs";
import { gates, holds, findings, lostSandbox } from "@/fake/attention";
import { Inbox } from "@/components/inbox/Inbox";

// The inbox: what needs a person, in both services (§Attention). `?item=`
// is the selection, so a notification or a link lands on the ask.
export const Route = createFileRoute("/inbox")({
  validateSearch: (s: Record<string, unknown>): { item?: string } => ({
    item: typeof s.item === "string" && s.item ? s.item : undefined,
  }),
  component: InboxPage,
});

export const inbox = () => buildInbox({ runs: [...fleet, lostSandbox], gates, holds, findings });

function InboxPage() {
  const { item } = Route.useSearch();
  const items = inbox();
  const moving = fleet.filter((r) => r.run.status === RunStatus.RUNNING || r.run.status === RunStatus.SELECTING).length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={item ? "hidden border-b border-border px-4 pt-3 pb-2 md:block md:px-5" : "border-b border-border px-4 pt-3 pb-2 md:px-5"}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-lg font-semibold">Inbox</h1>
          <span className="hidden text-xs text-faint sm:inline">what needs a person, in either service; an item leaves when its cause does</span>
        </div>
      </div>
      {items.length === 0 && (
        <p className="py-16 text-center text-sm text-faint">Nothing needs you. <Link to="/runs" search={{}} className="text-muted underline">{moving} runs moving</Link>.</p>
      )}
      {items.length > 0 && <Inbox items={items} selected={item} />}
    </div>
  );
}
