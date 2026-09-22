import { createClient, type Client, type Transport } from "@connectrpc/connect";
import { StoreService } from "@/gen/mill/v1/store_pb";

export function createMillClient(transport: Transport): Client<typeof StoreService> {
  return createClient(StoreService, transport);
}
