import { Link } from "@tanstack/react-router";
import { GitBranch, ExternalLink, Cpu, Clock, Coins, RotateCcw, Square, ChevronRight } from "lucide-react";
import { RunStatus, Tier } from "@/gen/mill/v1/mill_pb";
import type { ConsoleRun } from "@/domain/run";
import { Badge, statusTone } from "@/components/ui/Badge";
import { fmtDuration, fmtTokens, tokens, rounds, runStatusLabel } from "@/domain/rounds";
import { toMs } from "@/domain/time";
import { useUnit, UnitSwitch } from "@/components/ui/unit";

const tierLabel: Record<Tier, string> = {
  [Tier.UNSPECIFIED]: "unspecified",
  [Tier.QUICK_FIX]: "quick fix",
  [Tier.SMALL]: "small",
  [Tier.FEATURE]: "feature",
  [Tier.LARGE]: "large",
};

export function RunHeader({ run, daggerReachable = true }: { run: ConsoleRun; daggerReachable?: boolean }) {
  const dur = (run.run.endedAt ? toMs(run.run.endedAt) : Date.now()) - toMs(run.run.createdAt);
  const rs = rounds(run.stepRuns);
  const cache = Object.values(tokens(run.stepRuns)).reduce((a, b) => a + b.cache, 0);
  const label = runStatusLabel[run.run.status];
  const u = useUnit();
  const unit = u.unit;
  const costHint = u.hint(run.stepRuns) ?? (unit === "usd" ? "dollars as mill reports them" : "input + output; cache reads beside");
  const costValue = u.of(run.stepRuns);
  return (
    <header className="border-b border-border bg-surface px-4 pt-3 pb-3 md:px-5 md:pb-0">
      <nav className="hidden items-center gap-1 text-[11px] text-faint md:flex">
        <Link to="/runs" className="hover:text-text">Runs</Link>
        <ChevronRight className="size-3" />
        <span className="mono text-muted">{run.run.id.slice(0, 10)}…</span>
      </nav>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-base font-semibold tracking-tight md:text-lg">
            <span className="flex items-center gap-2">
              {daggerReachable ? (
                <Link
                  to="/projects/$slug/nodes/$number"
                  params={{ slug: run.project.slug, number: run.node.reference.split("#")[1] ?? "" }}
                  className="mono text-accent hover:underline"
                >
                  {run.node.reference}
                </Link>
              ) : (
                <span className="mono text-accent">{run.node.reference}</span>
              )}
              <Badge tone={statusTone(label)} dot={run.run.status === RunStatus.RUNNING} className="md:hidden">{label}</Badge>
            </span>
            {daggerReachable ? (
              <span className="min-w-0 basis-full md:basis-auto md:truncate">{run.node.title}</span>
            ) : (
              <span className="min-w-0 basis-full text-bad md:basis-auto md:truncate">skift unreachable — node details unavailable</span>
            )}
            <span className="hidden md:inline"><Badge tone={statusTone(label)} dot={run.run.status === RunStatus.RUNNING}>{label}</Badge></span>
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span className="flex items-center gap-1"><span className="text-faint">workflow</span> <span className="mono">{run.workflow.name}@{run.workflow.version.slice(0, 7)}</span></span>
            <span className="flex items-center gap-1"><span className="text-faint">gen</span> <span className="mono">{Number(run.run.generation)}</span></span>
            <span className="flex items-center gap-1"><span className="text-faint">tier</span> {tierLabel[run.run.tier]}</span>
            {daggerReachable ? (
              <a href={`${run.project.vcsUrl}/tree/${run.run.branch}`} className="flex items-center gap-1 hover:text-text" target="_blank" rel="noreferrer">
                <GitBranch className="size-3" /> <span className="mono">{run.run.branch}</span> <ExternalLink className="size-3 text-faint" />
              </a>
            ) : (
              <span className="flex items-center gap-1 text-muted">
                <GitBranch className="size-3" /> <span className="mono">{run.run.branch}</span>
              </span>
            )}
            {run.run.workerRef && (
              <Link to="/workers/$ref" params={{ ref: run.run.workerRef }} className="flex items-center gap-1 hover:text-text">
                <Cpu className="size-3" /> <span className="mono">{run.run.workerRef}</span>
              </Link>
            )}
          </div>
        </div>
        {/* Desktop: stat tiles and verbs on the right. Phone: one stats line, then the verbs full width, since answering from a phone is why the page exists. */}
        <div className="hidden items-center gap-2 md:flex">
          <Stat icon={Clock} label="elapsed" value={fmtDuration(dur)} />
          <Stat icon={Coins} label={unit === "usd" ? "cost" : "tokens in+out"} value={costValue} sub={unit === "usd" ? undefined : `${fmtTokens(cache)} cache`} hint={costHint} />
          <Stat icon={RotateCcw} label="rounds" value={String(rs.length)} />
          <UnitSwitch unit={unit} />
          <div className="ml-2 flex gap-1.5">
            <Verbs />
          </div>
        </div>
        <div className="flex w-full flex-col gap-2 md:hidden">
          <div className="mono flex flex-wrap items-center gap-x-3 text-xs text-muted">
            <span className="flex items-center gap-1"><Clock className="size-3 text-faint" />{fmtDuration(dur)}</span>
            <span className="flex items-center gap-1" title={costHint}><Coins className="size-3 text-faint" />{costValue} {unit === "tokens" && <span className="text-faint">· {fmtTokens(cache)} cache</span>}</span>
            <span className="flex items-center gap-1"><RotateCcw className="size-3 text-faint" />{rs.length} rounds</span>
            <UnitSwitch unit={unit} />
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
