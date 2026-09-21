// google.protobuf.Timestamp is the wire's own time (ADR-003): a fixture
// builds it with fromMs, and a screen that wants milliseconds or a Date
// reads it back through toMs/toDate rather than a hand-rolled ISO string.
import { timestampDate, timestampFromMs, timestampMs, type Timestamp } from "@bufbuild/protobuf/wkt";

export const fromMs = (ms: number): Timestamp => timestampFromMs(ms);

export const toMs = (t: Timestamp | undefined): number => (t ? timestampMs(t) : 0);

export const toDate = (t: Timestamp | undefined): Date => (t ? timestampDate(t) : new Date(0));
