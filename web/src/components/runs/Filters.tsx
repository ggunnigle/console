import { Link, useNavigate, useLocation } from "@tanstack/react-router";
import { X } from "lucide-react";
import { RunStatus } from "@/gen/mill/v1/mill_pb";
import { runStatusLabel } from "@/domain/rounds";
import { cn } from "@/components/ui/cn";

// The reserved filters of the runs address: project, status, worker, node,
// and the one derived filter, need. Each is a search param and nothing
// else; a chip sets it, a cross clears it, a link from a node or worker
// page arrives with it set.
export interface Filter {
  project?: string;
  status?: RunStatus;
  worker?: string;
  node?: string;
  need?: "person";
}

// Structural, not ConsoleRun: /runs/history's HistoryRun carries the same
// run.workerRef/project.slug with no stepRuns array, and this reads nothing else.
export function Filters({ filter, runs, needs, statuses }: { filter: Filter; runs: { run: { workerRef: string }; project: { slug: string } }[]; needs?: number; statuses: RunStatus[] }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const workers = [...new Set(runs.map((r) => r.run.workerRef).filter(Boolean))].sort();
  const projects = [...new Set(runs.map((r) => r.project.slug))].sort();
  const set = (patch: Partial<Filter>) => navigate({ to: pathname, search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }) });
  const chip = (on: boolean) => cn("rounded-full border px-2 py-0.5 text-xs", on ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted hover:text-text");

  return (
    <div className="flex flex-wrap items-center gap-1">
      {needs !== undefined && (
        <Link to={pathname} search={(prev) => ({ ...prev, need: filter.need ? undefined : "person" })} className={chip(!!filter.need)}>
          needs a person <span className="mono ml-1 text-wait">{needs}</span>
        </Link>
      )}
      <select
        aria-label="status"
        value={filter.status ?? ""}
        onChange={(e) => set({ status: e.target.value ? (Number(e.target.value) as RunStatus) : undefined })}
        className={cn("rounded-full border bg-transparent px-2 py-0.5 text-xs", filter.status ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted")}
      >
        <option value="">any status</option>
        {statuses.map((s) => <option key={s} value={s}>{runStatusLabel[s]}</option>)}
      </select>
      {(workers.length > 1 || filter.worker) && (
        <select
          aria-label="worker"
          value={filter.worker ?? ""}
          onChange={(e) => set({ worker: e.target.value || undefined })}
          className={cn("mono rounded-full border bg-transparent px-2 py-0.5 text-xs", filter.worker ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted")}
        >
          <option value="">any worker</option>
          {workers.map((w) => <option key={w} value={w}>{w}</option>)}
        </select>
      )}
      {projects.length > 1 && (
        <select
          aria-label="project"
          value={filter.project ?? ""}
          onChange={(e) => set({ project: e.target.value || undefined })}
          className={cn("mono rounded-full border bg-transparent px-2 py-0.5 text-xs", filter.project ? "border-border-strong bg-surface-3 text-text" : "border-transparent text-muted")}
        >
          <option value="">any project</option>
          {projects.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      )}
      {filter.node && (
        <Link to={pathname} search={(prev) => ({ ...prev, node: undefined })} className={cn(chip(true), "mono flex items-center gap-1")}>
          {filter.node} <X className="size-3" />
        </Link>
      )}
    </div>
  );
}
