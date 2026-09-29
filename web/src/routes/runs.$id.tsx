import { createContext, useContext } from "react";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { LiveRun } from "@/domain/run";
import { useConsoleRun } from "@/services/run";
import { useTransports } from "@/routes/__root";
import { inspectOptions } from "@/services/mill/queries";
import { RunHeader } from "@/components/run/RunHeader";
import { Stepper } from "@/components/run/Stepper";
import { UnitContext, type Unit } from "@/components/ui/unit";

export type View = "rounds" | "grid" | "waterfall";

export const Route = createFileRoute("/runs/$id")({
  validateSearch: (s: Record<string, unknown>): { view?: View; unit?: Unit } => ({
    view: s.view === "grid" || s.view === "waterfall" ? s.view : s.view === "rounds" ? "rounds" : undefined,
    unit: s.unit === "usd" ? "usd" : undefined,
  }),
  component: RunLayout,
});

export const ConsoleRunContext = createContext<LiveRun | undefined>(undefined);

export function useConsoleRunContext(): LiveRun {
  const live = useContext(ConsoleRunContext);
  if (!live) throw new Error("useConsoleRunContext must be used within RunLayout");
  return live;
}

function RunLayout() {
  const { id } = Route.useParams();
  const { unit = "tokens" } = Route.useSearch();
  const { mill } = useTransports();
  // Same Inspect query useConsoleRun makes internally, deduped by React
  // Query's cache: this read exists only to tell "still loading"/"errored"/
  // "selecting, no workflow yet" apart for the placeholder below, since
  // useConsoleRun collapses all three to `undefined`.
  const inspect = useQuery(inspectOptions(mill, id));
  const live = useConsoleRun(id);

  if (inspect.isPending) return <Placeholder text="Loading run…" />;
  if (inspect.isError) return <Placeholder text="Could not load this run." />;
  if (!inspect.data?.summary?.run) return <Placeholder text="Run not found." />;
  if (!inspect.data.workflow) return <Placeholder text="Selecting a workflow…" />;
  if (!live) return <Placeholder text="Loading run…" />;

  // Phone: the whole page scrolls, header included. Desktop: header and
  // stepper stay put and the body scrolls.
  return (
    <ConsoleRunContext.Provider value={live}>
      <UnitContext.Provider value={unit}>
        <div className="flex h-full min-h-0 flex-col overflow-y-auto md:overflow-hidden">
          <RunHeader run={live.run} daggerReachable={live.daggerReachable} />
          <div className="border-b border-border bg-surface">
            <Stepper run={live.run} />
          </div>
          <Outlet />
        </div>
      </UnitContext.Provider>
    </ConsoleRunContext.Provider>
  );
}

function Placeholder({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center text-sm text-faint">{text}</div>;
}
