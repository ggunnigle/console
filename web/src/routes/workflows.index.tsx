import { createFileRoute, Link } from "@tanstack/react-router";
import { runs as everyRun } from "@/fake/fleet";
import { toMs } from "@/domain/time";
import { Funnel } from "@/components/workflows/Funnel";
import { NOW } from "@/fake/run";
import { cn } from "@/components/ui/cn";
import { UnitContext, UnitSwitch, type Unit } from "@/components/ui/unit";

type Since = 7 | 14 | 30;

// Workflows: every version the window's runs followed, and where those
// runs died. The unit here is the workflow version, which is why this is
// not a runs view: a regression shows up as one version's funnel, not as
// any run's story. Definitions come from mill's ListWorkflows and
// GetWorkflow; the funnel from the window's runs.
export const Route = createFileRoute("/workflows/")({
  validateSearch: (s: Record<string, unknown>): { since?: Since; unit?: Unit } => ({
    since: ([7, 30] as const).find((v) => v === Number(s.since)),
    unit: s.unit === "usd" ? "usd" : undefined,
  }),
  component: WorkflowsPage,
});

function WorkflowsPage() {
  const { since = 14, unit = "tokens" } = Route.useSearch();
  const window = NOW - since * 86_400_000;
  const runs = Object.values(everyRun).filter((r) => r.run.endedAt && toMs(r.run.endedAt) >= window);
  return (
    <UnitContext.Provider value={unit}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 border-b border-border bg-bg/95 px-4 pt-3 backdrop-blur md:px-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg font-semibold">Workflows</h1>
            <span className="hidden text-xs text-faint sm:inline">each version the window's runs followed, and where they died</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 pb-2">
            <span className="flex items-center gap-1">
              {([7, 14, 30] as const).map((d) => (
                <Link
                  key={d}
                  to="/workflows"
                  search={(prev) => ({ ...prev, since: d === 14 ? undefined : d })}
                  className={cn("mono rounded-full border px-2 py-0.5 text-xs", since === d ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted hover:text-text")}
                >
                  {d}d
                </Link>
              ))}
            </span>
            <span className="ml-auto"><UnitSwitch unit={unit} /></span>
          </div>
        </div>
        <div className="px-4 py-4 md:px-5">
          <Funnel runs={runs} />
        </div>
      </div>
    </UnitContext.Provider>
  );
}
