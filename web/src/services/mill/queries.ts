import type { Transport } from "@connectrpc/connect";
import { createConnectQueryKey, createQueryOptions } from "@connectrpc/connect-query";
import type { MessageInitShape } from "@bufbuild/protobuf";
import type { QueryKey } from "@tanstack/react-query";
import {
  StoreService,
  type CostRequestSchema,
  type GetWorkflowRequestSchema,
  type ListRunsRequestSchema,
  type ListWorkflowsRequestSchema,
  type StatusRequestSchema,
} from "@/gen/mill/v1/store_pb";
import { RunStatus } from "@/gen/mill/v1/mill_pb";

// A run that will not change again.
export const TERMINAL = new Set([RunStatus.DONE, RunStatus.FAILED, RunStatus.ABANDONED]);

// The runs index's own default: everything but DONE/ABANDONED, which are
// /runs/history's (docs/domain-model.md §Addresses). FAILED is included
// even though it's in TERMINAL above — a failed run can still need a
// person (§Attention) even though the run record itself won't change again.
export const DEFAULT_STATUSES = [RunStatus.SELECTING, RunStatus.RUNNING, RunStatus.STOPPED, RunStatus.WAITING, RunStatus.PARKED, RunStatus.FAILED];

// Key builders never carry a transport: createConnectQueryKey only adds a
// transport component when one is passed in, and these are used as
// invalidateQueries filters (watch.ts), not as fetch keys — a filter that
// named a transport would stop matching the moment the transport is
// recreated (e.g. on reconnect), so it is left out on purpose.

export function runKey(id: string): QueryKey {
  return createConnectQueryKey({
    schema: StoreService.method.inspect,
    input: { id },
    cardinality: "finite",
  });
}

const RUNS_KEY: QueryKey = createConnectQueryKey({
  schema: StoreService.method.status,
  input: {},
  cardinality: "finite",
});

export function runsKey(): QueryKey {
  return RUNS_KEY;
}

// workerKey, inboxKey, homeKey, and historyKey are a forward contract: no
// RPC in this node backs a worker, inbox, home, or history query yet, so
// these are plain literal keys rather than connect-query keys. Whichever
// node builds those screens' queries must start their query keys with
// these same literals, or the invalidation watch.ts issues for them
// becomes a silent no-op.
export function workerKey(ref: string): QueryKey {
  return ["worker", ref];
}

const INBOX_KEY: QueryKey = ["inbox"];
const HOME_KEY: QueryKey = ["home"];
const HISTORY_KEY: QueryKey = ["history"];

export function inboxKey(): QueryKey {
  return INBOX_KEY;
}

export function homeKey(): QueryKey {
  return HOME_KEY;
}

export function historyKey(): QueryKey {
  return HISTORY_KEY;
}

// listWorkflowsKey, costKey, and endedRunsKey carry no input: each acts as
// a prefix over every window/page variant already cached, so one
// invalidation (watch.ts) covers all of them.
export function listWorkflowsKey(): QueryKey {
  return createConnectQueryKey({ schema: StoreService.method.listWorkflows, cardinality: "finite" });
}

export function costKey(): QueryKey {
  return createConnectQueryKey({ schema: StoreService.method.cost, cardinality: "finite" });
}

export function endedRunsKey(): QueryKey {
  return createConnectQueryKey({ schema: StoreService.method.listRuns, cardinality: "finite" });
}

export function statusOptions(transport: Transport, input: MessageInitShape<typeof StatusRequestSchema> = {}) {
  return createQueryOptions(StoreService.method.status, input, { transport });
}

export function inspectOptions(transport: Transport, id: string) {
  return createQueryOptions(StoreService.method.inspect, { id }, { transport });
}

export function getWorkflowOptions(
  transport: Transport,
  input: MessageInitShape<typeof GetWorkflowRequestSchema>,
) {
  return createQueryOptions(StoreService.method.getWorkflow, input, { transport });
}

export function listWorkflowsOptions(
  transport: Transport,
  input: MessageInitShape<typeof ListWorkflowsRequestSchema>,
) {
  return createQueryOptions(StoreService.method.listWorkflows, input, { transport });
}

export function costOptions(transport: Transport, input: MessageInitShape<typeof CostRequestSchema>) {
  return createQueryOptions(StoreService.method.cost, input, { transport });
}

export function endedRunsOptions(transport: Transport, input: MessageInitShape<typeof ListRunsRequestSchema>) {
  return createQueryOptions(StoreService.method.listRuns, input, { transport });
}

export function whoAmIOptions(transport: Transport) {
  return createQueryOptions(StoreService.method.whoAmI, {}, { transport });
}

export function healthOptions(transport: Transport) {
  return createQueryOptions(StoreService.method.health, {}, { transport });
}
