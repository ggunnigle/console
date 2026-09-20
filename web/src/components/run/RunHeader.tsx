import { Link } from "@tanstack/react-router";
import { GitBranch, ExternalLink, Cpu, Clock, Coins, RotateCcw, Square, ChevronRight } from "lucide-react";
import type { Run } from "@/fake/types";
import { Badge, statusTone } from "@/components/ui/Badge";
import { fmtDuration, fmtTokens, sumTokens, tokens, rounds } from "@/domain/rounds";
import { NOW } from "@/fake/run";

export function RunHeader({ run }: { run: Run }) {
  const dur = (run.ended_at ? Date.parse(run.ended_at) : NOW) - Date.parse(run.created_at);
  const rs = rounds(run);
  const cache = Object.values(tokens(run.step_runs)).reduce((a, b) => a + b.cache, 0);
  return (
    <header className="border-b border-border bg-surface px-5 pt-3 pb-0">
      <nav className="flex items-center gap-1 text-[11px] text-faint">
        <Link to="/runs" className="hover:text-text">Runs</Link>
        <ChevronRight className="size-3" />
        <span className="mono text-muted">{run.id.slice(0, 10)}…</span>
      </nav>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Link
              to="/projects/$slug/nodes/$number"
              params={{ slug: run.project_slug, number: String(run.node_number) }}
              className="mono text-accent hover:underline"
            >
              {run.node_ref}
            </Link>
            <span className="truncate">{run.node_title}</span>
            <Badge tone={statusTone(run.status)} dot={run.status === "running"}>{run.status}</Badge>
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span className="flex items-center gap-1"><span className="text-faint">workflow</span> <span className="mono">{run.workflow.name}@{run.workflow.version.slice(0, 7)}</span></span>
            <span className="flex items-center gap-1"><span className="text-faint">gen</span> <span className="mono">{run.generation}</span></span>
            <span className="flex items-center gap-1"><span className="text-faint">tier</span> {run.tier}</span>
            <a href={`${run.vcs_url}/tree/${run.branch}`} className="flex items-center gap-1 hover:text-text" target="_blank" rel="noreferrer">
              <GitBranch className="size-3" /> <span className="mono">{run.branch}</span> <ExternalLink className="size-3 text-faint" />
            </a>
            <Link to="/workers/$ref" params={{ ref: run.worker_ref }} className="flex items-center gap-1 hover:text-text">
              <Cpu className="size-3" /> <span className="mono">{run.worker_ref}</span>
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Stat icon={Clock} label="elapsed" value={fmtDuration(dur)} />
          <Stat icon={Coins} label="tokens in+out" value={fmtTokens(sumTokens(run.step_runs))} sub={`${fmtTokens(cache)} cache`} hint="input + output; cache reads beside. Dollars: filed against mill" />
          <Stat icon={RotateCcw} label="rounds" value={String(rs.length)} />
          <div className="ml-2 flex gap-1.5">
            <button className="rounded-md border border-border px-2.5 py-1 text-xs text-muted hover:border-bad hover:text-bad" title="Verb: cancel the current step, leave the run resumable">
              <Square className="mr-1 inline size-3" />cancel
            </button>
            <button className="rounded-md border border-border px-2.5 py-1 text-xs text-muted hover:border-accent hover:text-text" title="Verb: rerun from a step">
              <RotateCcw className="mr-1 inline size-3" />rerun…
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

function Stat({ icon: Icon, label, value, sub, hint }: { icon: typeof Clock; label: string; value: string; sub?: string; hint?: string }) {
  return (
    <div className="flex flex-col items-end px-2" title={hint}>
      <span className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-faint"><Icon className="size-3" />{label}</span>
      <span className="mono text-sm">{value}{sub && <span className="ml-1 text-[11px] text-faint">· {sub}</span>}</span>
    </div>
  );
}
