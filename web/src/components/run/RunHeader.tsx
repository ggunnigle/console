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
    <header className="border-b border-border bg-surface px-4 pt-3 pb-3 md:px-5 md:pb-0">
      <nav className="hidden items-center gap-1 text-[11px] text-faint md:flex">
        <Link to="/runs" className="hover:text-text">Runs</Link>
        <ChevronRight className="size-3" />
        <span className="mono text-muted">{run.id.slice(0, 10)}…</span>
      </nav>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-base font-semibold tracking-tight md:text-lg">
            <span className="flex items-center gap-2">
              <Link
                to="/projects/$slug/nodes/$number"
                params={{ slug: run.project_slug, number: String(run.node_number) }}
                className="mono text-accent hover:underline"
              >
                {run.node_ref}
              </Link>
              <Badge tone={statusTone(run.status)} dot={run.status === "running"} className="md:hidden">{run.status}</Badge>
            </span>
            <span className="min-w-0 basis-full md:basis-auto md:truncate">{run.node_title}</span>
            <span className="hidden md:inline"><Badge tone={statusTone(run.status)} dot={run.status === "running"}>{run.status}</Badge></span>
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
        {/* Desktop: stat tiles and verbs on the right. Phone: one stats line, then the verbs full width, since answering from a phone is why the page exists. */}
        <div className="hidden items-center gap-2 md:flex">
          <Stat icon={Clock} label="elapsed" value={fmtDuration(dur)} />
          <Stat icon={Coins} label="tokens in+out" value={fmtTokens(sumTokens(run.step_runs))} sub={`${fmtTokens(cache)} cache`} hint="input + output; cache reads beside. Dollars: filed against mill" />
          <Stat icon={RotateCcw} label="rounds" value={String(rs.length)} />
          <div className="ml-2 flex gap-1.5">
            <Verbs />
          </div>
        </div>
        <div className="flex w-full flex-col gap-2 md:hidden">
          <div className="mono flex flex-wrap items-center gap-x-3 text-xs text-muted">
            <span className="flex items-center gap-1"><Clock className="size-3 text-faint" />{fmtDuration(dur)}</span>
            <span className="flex items-center gap-1"><Coins className="size-3 text-faint" />{fmtTokens(sumTokens(run.step_runs))} <span className="text-faint">· {fmtTokens(cache)} cache</span></span>
            <span className="flex items-center gap-1"><RotateCcw className="size-3 text-faint" />{rs.length} rounds</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Verbs />
          </div>
        </div>
      </div>
    </header>
  );
}

function Verbs() {
  return (
    <>
      <button className="rounded-md border border-border px-2.5 py-1.5 text-xs text-muted hover:border-bad hover:text-bad md:py-1" title="Verb: cancel the current step, leave the run resumable">
        <Square className="mr-1 inline size-3" />cancel
      </button>
      <button className="rounded-md border border-border px-2.5 py-1.5 text-xs text-muted hover:border-accent hover:text-text md:py-1" title="Verb: rerun from a step">
        <RotateCcw className="mr-1 inline size-3" />rerun…
      </button>
    </>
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
