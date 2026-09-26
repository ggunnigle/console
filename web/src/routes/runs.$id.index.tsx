import { createFileRoute, Link, getRouteApi } from "@tanstack/react-router";
import { RoundTimeline } from "@/components/run/RoundTimeline";
import { RoundGrid } from "@/components/run/RoundGrid";
import { Waterfall } from "@/components/run/Waterfall";
import { cn } from "@/components/ui/cn";
import { useConsoleRunContext } from "./runs.$id";
import type { View } from "./runs.$id";

export const Route = createFileRoute("/runs/$id/")({ component: RunPage });

const parent = getRouteApi("/runs/$id");
const views: Array<{ id: View; label: string; blurb: string }> = [
  { id: "rounds", label: "Rounds", blurb: "the run as a story, round by round" },
  { id: "grid", label: "Grid", blurb: "steps across, rounds down, revise as an arrow" },
  { id: "waterfall", label: "Waterfall", blurb: "every attempt on the run's clock" },
];

function RunPage() {
  const { run } = useConsoleRunContext();
  const { view = "rounds" } = parent.useSearch();
  return (
    <div className="md:min-h-0 md:flex-1 md:overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-bg/95 px-4 py-2 backdrop-blur md:px-5">
        <div role="tablist" data-testid="view-switch" className="flex rounded-md border border-border p-0.5 text-xs">
          {views.map((v) => (
            <Link
              key={v.id}
              to="/runs/$id"
              params={{ id: run.run.id }}
              search={(prev) => ({ ...prev, view: v.id === "rounds" ? undefined : v.id })}
              role="tab"
              aria-selected={view === v.id}
              className={cn("rounded-sm px-2.5 py-1", view === v.id ? "bg-surface-3 text-text" : "text-muted hover:text-text")}
            >
              {v.label}
            </Link>
          ))}
        </div>
        <span className="hidden text-[11px] text-faint md:inline">{views.find((v) => v.id === view)?.blurb}</span>
      </div>
      <div className="px-4 py-4 md:px-5">
        {view === "rounds" && <RoundTimeline run={run} />}
        {view === "grid" && <RoundGrid run={run} />}
        {view === "waterfall" && <Waterfall run={run} />}
      </div>
    </div>
  );
}
