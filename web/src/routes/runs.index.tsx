import { createFileRoute, Link } from "@tanstack/react-router";
import { runs } from "@/fake/run";
import { Badge, statusTone } from "@/components/ui/Badge";
import { rounds, position } from "@/domain/rounds";

export const Route = createFileRoute("/runs/")({ component: RunsIndex });

function RunsIndex() {
  return (
    <div className="p-5">
      <h1 className="mb-3 text-lg font-semibold">Runs</h1>
      <table className="w-full text-xs">
        <thead className="text-left text-[10px] uppercase tracking-wide text-faint">
          <tr><th className="py-1 font-medium">node</th><th className="font-medium">status</th><th className="font-medium">step</th><th className="font-medium">rounds</th><th className="font-medium">worker</th></tr>
        </thead>
        <tbody>
          {Object.values(runs).map((r) => {
            const cur = position(r).find((p) => p.status === "running" || p.status === "waiting" || p.status === "failed");
            return (
              <tr key={r.id} className="border-t border-border hover:bg-surface-2">
                <td className="py-2"><Link to="/runs/$id" params={{ id: r.id }} className="text-accent hover:underline"><span className="mono">{r.node_ref}</span> {r.node_title}</Link></td>
                <td><Badge tone={statusTone(r.status)} dot={r.status === "running"}>{r.status}</Badge></td>
                <td className="mono">{cur ? `${cur.step}/${cur.latest?.attempt}` : "—"}</td>
                <td className="mono">{rounds(r).length}</td>
                <td className="mono text-muted">{r.worker_ref}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
