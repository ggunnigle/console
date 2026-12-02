import { createConnectTransport } from "@connectrpc/connect-web";
import type { Transport } from "@connectrpc/connect";

// Binary protobuf over the Connect protocol. skift's JSON codec writes
// enums by their short lowercase names ("done", "blocks"; skift ADR-008),
// which protobuf-es's JSON reader does not accept, so over JSON every skift
// enum read as UNSPECIFIED. The binary encoding has no enum names to differ
// on.
export function createSkiftTransport(baseUrl: string): Transport {
  return createConnectTransport({ baseUrl, useBinaryFormat: true });
}
