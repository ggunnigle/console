import { createClient, type Client, type Transport } from "@connectrpc/connect";
import { GraphService } from "@/gen/dagger/v1/service_pb";

export function createDaggerClient(transport: Transport): Client<typeof GraphService> {
  return createClient(GraphService, transport);
}
