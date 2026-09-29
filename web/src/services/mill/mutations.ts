import type { Transport } from "@connectrpc/connect";
import { useMutation } from "@connectrpc/connect-query";
import { StoreService } from "@/gen/mill/v1/store_pb";

// An action is a request, and the screen waits for the wire
// (docs/core-principles.md §6): neither hook writes to the query cache on
// success. The watch hook's own invalidation (services/mill/watch.ts) is
// what changes the screen once mill's stream reports the event.

export function useCancel(transport: Transport) {
  return useMutation(StoreService.method.cancel, { transport });
}

export function useRerun(transport: Transport) {
  return useMutation(StoreService.method.rerun, { transport });
}
