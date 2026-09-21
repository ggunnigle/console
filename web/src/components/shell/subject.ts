import { useMatches, useLocation } from "@tanstack/react-router";
import { runs } from "@/fake/fleet";
import { rounds } from "@/domain/rounds";

// What the operator is looking at, derived from the router on every screen.
// This is the system message the assistant drawer sends with each turn
// (docs/roadmap.md M4): the address and the facts it names, nothing more.
export interface Subject {
  screen: string;
  path: string;
  facts: string[];
}

export function useSubject(): Subject {
  const matches = useMatches();
  const { pathname, searchStr } = useLocation();
  const path = pathname + searchStr;
  const params = Object.assign({}, ...matches.map((m) => m.params)) as Record<string, string>;
  const search = Object.assign({}, ...matches.map((m) => m.search)) as Record<string, string>;
  const leaf = matches.at(-1)?.routeId ?? "/";

  if (params.stepRunId && params.id && runs[params.id]) {
    const run = runs[params.id];
    const s = run.step_runs.find((x) => x.id === params.stepRunId);
    if (s) {
      const round = rounds(run).find((r) => r.steps.includes(s));
      const ws = run.workflow.steps.find((w) => w.name === s.step_name);
      return {
        screen: "step run",
        path,
        facts: [
          `run ${run.id} for ${run.node_ref} (${run.node_title}), status ${run.status}`,
          `step ${s.step_name} attempt ${s.attempt}, kind ${s.kind}, status ${s.status}, round ${round?.index}${round?.live ? " (live)" : ""}`,
          ws?.skill ? `skill ${ws.skill}` : undefined,
          s.session_name ? `session ${s.session_name} (${s.session_id})` : undefined,
          s.evidence ? `evidence ${s.evidence.kind}${s.evidence.kind === "verdict" ? `: ${s.evidence.decision}` : ""}` : "no evidence yet",
          `tab ${search.tab ?? "transcript"}`,
        ].filter((x): x is string => !!x),
      };
    }
  }
  if (params.id && runs[params.id]) {
    const run = runs[params.id];
    const rs = rounds(run);
    return {
      screen: "run",
      path,
      facts: [
        `run ${run.id} for ${run.node_ref} (${run.node_title}), status ${run.status}, workflow ${run.workflow.name}@${run.workflow.version.slice(0, 7)}`,
        `${rs.length} rounds; live round ${rs.at(-1)!.index} opened by ${rs.at(-1)!.cause ? `${rs.at(-1)!.cause!.step_name}/${rs.at(-1)!.cause!.attempt}` : "the start of the run"}`,
        `view ${search.view ?? "rounds"}`,
      ],
    };
  }
  if (params.slug && params.number) return { screen: "node", path, facts: [`node ${params.slug}#${params.number}`] };
  if (params.ref) return { screen: "worker", path, facts: [`worker ${params.ref}`] };
  const named: Record<string, string> = { "/runs/": "runs list", "/runs/history": "run history", "/workflows/": "workflows", "/inbox": "inbox", "/projects/": "projects", "/workers/": "workers list", "/settings": "settings" };
  return { screen: named[leaf] ?? leaf, path, facts: [] };
}

export function systemMessage(s: Subject): string {
  return [`The operator is looking at the ${s.screen} screen at ${s.path}.`, ...s.facts.map((f) => `- ${f}`)].join("\n");
}
