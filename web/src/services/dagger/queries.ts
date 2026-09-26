import type { Transport } from "@connectrpc/connect";
import { createConnectQueryKey, createQueryOptions } from "@connectrpc/connect-query";
import type { MessageInitShape } from "@bufbuild/protobuf";
import type { QueryKey } from "@tanstack/react-query";
import { GraphService, type GetNodeRequestSchema, type GetProjectRequestSchema } from "@/gen/dagger/v1/service_pb";

export const DAGGER_POLL_INTERVAL_MS = 3000;

export function nodeKey(input: MessageInitShape<typeof GetNodeRequestSchema>): QueryKey {
  return createConnectQueryKey({
    schema: GraphService.method.getNode,
    input,
    cardinality: "finite",
  });
}

export function getNodeOptions(transport: Transport, input: MessageInitShape<typeof GetNodeRequestSchema>) {
  return createQueryOptions(GraphService.method.getNode, input, { transport });
}

export function projectKey(input: MessageInitShape<typeof GetProjectRequestSchema>): QueryKey {
  return createConnectQueryKey({
    schema: GraphService.method.getProject,
    input,
    cardinality: "finite",
  });
}

export function getProjectOptions(transport: Transport, input: MessageInitShape<typeof GetProjectRequestSchema>) {
  return createQueryOptions(GraphService.method.getProject, input, { transport });
}

// dagger has no Health/WhoAmI RPC yet (service_pb.ts lists only
// GraphService, WorkService, EventService). ListProjects with a page size
// of one is the cheapest call with no required fields, so it stands in as
// a reachability probe until dagger files a real one; replace this with
// that RPC's options once it exists.
export function reachabilityOptions(transport: Transport) {
  return createQueryOptions(
    GraphService.method.listProjects,
    { includeArchived: false, pageSize: 1 },
    { transport },
  );
}
