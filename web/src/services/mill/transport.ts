import { createConnectTransport } from "@connectrpc/connect-web";
import type { Transport } from "@connectrpc/connect";

// JSON over the Connect protocol (createConnectTransport's default): the
// same wire format mill's other clients (mill mcp, mill doctor) speak.
export function createMillTransport(baseUrl: string): Transport {
  return createConnectTransport({ baseUrl });
}
