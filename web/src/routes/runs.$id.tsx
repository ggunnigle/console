import { createFileRoute, Outlet, notFound } from "@tanstack/react-router";
import { runs } from "@/fake/fleet";
import { RunHeader } from "@/components/run/RunHeader";
import { Stepper } from "@/components/run/Stepper";

export type View = "rounds" | "grid" | "waterfall";

export const Route = createFileRoute("/runs/$id")({
  validateSearch: (s: Record<string, unknown>): { view?: View } => ({
    view: s.view === "grid" || s.view === "waterfall" ? s.view : s.view === "rounds" ? "rounds" : undefined,
  }),
  loader: ({ params }) => {
    const run = runs[params.id];
    if (!run) throw notFound();
    return run;
  },
  component: RunLayout,
});

function RunLayout() {
  const run = Route.useLoaderData();
  // Phone: the whole page scrolls, header included. Desktop: header and
  // stepper stay put and the body scrolls.
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto md:overflow-hidden">
      <RunHeader run={run} />
      <div className="border-b border-border bg-surface">
        <Stepper run={run} />
      </div>
      <Outlet />
    </div>
  );
}
