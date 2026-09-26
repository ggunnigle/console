import { createConnectTransport } from "@connectrpc/connect-web";
import type { Transport } from "@connectrpc/connect";

// JSON over the Connect protocol (createConnectTransport's default).
export function createSkiftTransport(baseUrl: string): Transport {
  return createConnectTransport({ baseUrl });
}
