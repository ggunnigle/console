import type { Transport } from "@connectrpc/connect";
import { createConnectQueryKey, createQueryOptions } from "@connectrpc/connect-query";
import type { MessageInitShape } from "@bufbuild/protobuf";
import type { QueryKey } from "@tanstack/react-query";
import { StoreService, type GetWorkflowRequestSchema } from "@/gen/mill/v1/store_pb";
import { RunStatus } from "@/gen/mill/v1/mill_pb";

// A run that will not change again.
export const TERMINAL = new Set([RunStatus.DONE, RunStatus.FAILED, RunStatus.ABANDONED]);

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

// workerKey, inboxKey, homeKey, historyKey, and workflowsKey are a forward
// contract: no RPC in this node backs a worker, inbox, home, history, or
// workflows query yet, so these are plain literal keys rather than
// connect-query keys. Whichever node builds those screens' queries must
// start their query keys with these same literals, or the invalidation
// watch.ts issues for them becomes a silent no-op.
export function workerKey(ref: string): QueryKey {
  return ["worker", ref];
}

const INBOX_KEY: QueryKey = ["inbox"];
const HOME_KEY: QueryKey = ["home"];
const HISTORY_KEY: QueryKey = ["history"];
const WORKFLOWS_KEY: QueryKey = ["workflows"];

export function inboxKey(): QueryKey {
  return INBOX_KEY;
}

export function homeKey(): QueryKey {
  return HOME_KEY;
}

export function historyKey(): QueryKey {
  return HISTORY_KEY;
}

export function workflowsKey(): QueryKey {
  return WORKFLOWS_KEY;
}

export function statusOptions(transport: Transport) {
  return createQueryOptions(StoreService.method.status, {}, { transport });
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

export function whoAmIOptions(transport: Transport) {
  return createQueryOptions(StoreService.method.whoAmI, {}, { transport });
}

export function healthOptions(transport: Transport) {
  return createQueryOptions(StoreService.method.health, {}, { transport });
}
