// Placeholder shapes named after mill.v1 messages. The real console reads
// these from web/src/gen (ADR-003); the prototype hand-writes the subset the
// run page touches so the screens have something to render.

export type StepKind = "skill" | "check" | "gate" | "preparatory";
export type StepRunStatus = "running" | "closed" | "failed" | "aborted" | "superseded";
export type RunStatus = "selecting" | "running" | "waiting" | "parked" | "done" | "failed" | "abandoned";

export interface WorkflowStep {
  name: string;
  kind: StepKind;
  session?: string;
  skill?: string;
  evidence: "artifact" | "commit" | "exit" | "verdict" | "url" | "status" | "gate" | "structured";
  on_failure?: string;
  retries: number;
  harness?: { model: string; effort: string };
}

export interface Workflow {
  name: string;
  version: string;
  steps: WorkflowStep[];
}

export interface Finding {
  severity: "blocking" | "note";
  criterion: string;
  summary: string;
}

export type Evidence =
  | { kind: "artifact"; digest: string; path?: string }
  | { kind: "commit"; commit: string }
  | { kind: "exit"; status: number; output?: string }
  | { kind: "verdict"; decision: "approve" | "revise"; findings: Finding[] }
  | { kind: "url"; url: string }
  | { kind: "status"; status: string }
  | { kind: "gate"; gate: string; auto: boolean };

export interface ModelTotals {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  // Dollars as the service reports them from its own rate table. Filed
  // against mill (docs/domain-model.md §Usage); the fake stands in.
  usd?: number;
}

export interface StepRun {
  id: string;
  run_id: string;
  step_name: string;
  attempt: number;
  kind: StepKind;
  status: StepRunStatus;
  session_id?: string;
  session_name?: string;
  feedback_from?: string;
  auto_approved?: boolean;
  base_commit?: string;
  exit?: { status: number; reason?: string };
  started_at: string;
  ended_at?: string;
  evidence?: Evidence;
  totals: ModelTotals[];
  heartbeats: number;
}

export interface Run {
  id: string;
  node_id: string;
  node_ref: string;
  node_title: string;
  project_slug: string;
  node_number: number;
  generation: number;
  workflow: Workflow;
  status: RunStatus;
  parked_reason?: string;
  gate_node_id?: string;
  worker_ref: string;
  branch: string;
  tier: string;
  vcs_url: string;
  created_at: string;
  ended_at?: string;
  step_runs: StepRun[];
}
