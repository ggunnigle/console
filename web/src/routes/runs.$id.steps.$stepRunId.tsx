import { createFileRoute, notFound } from "@tanstack/react-router";
import { findStepRun } from "@/domain/run";
import { StepDetail, type Tab } from "@/components/step/StepDetail";
import { useConsoleRunContext } from "./runs.$id";

export const Route = createFileRoute("/runs/$id/steps/$stepRunId")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({
    tab: s.tab === "evidence" || s.tab === "cost" ? s.tab : undefined,
  }),
  component: StepPage,
});

function StepPage() {
  const { run } = useConsoleRunContext();
  const { stepRunId } = Route.useParams();
  const { tab = "transcript" } = Route.useSearch();
  const s = findStepRun(run, stepRunId);
  if (!s) throw notFound();
  return <StepDetail run={run} s={s} tab={tab} />;
}
