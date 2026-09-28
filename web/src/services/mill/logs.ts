import { useEffect, useRef, useState } from "react";
import type { Client } from "@connectrpc/connect";
import { StoreService } from "@/gen/mill/v1/store_pb";
import type { Activity } from "@/gen/mill/v1/mill_pb";

// docs/activity.md §The RPC: a step page opens on tail+follow, pages
// backward with before, expands a cut body with after+limit 1, and resumes
// a drop with after. The request here always carries step and attempt, so
// the stream never ends with RunEnd (that frame is only for the no-step,
// every-run shape of the request) — it ends with the attempt's own
// attempt_ended record, folded like any other activity, and the stream
// simply closing. A clean close (the for-await loop returning without
// throwing) is therefore always "the attempt ended", never a resync.

const BACKOFF_BASE_MS = 500;
const BACKOFF_CAP_MS = 15_000;
const BACKOFF_JITTER = 0.3;
const TAIL = 200n;
const PAGE = 200n;

export type StepActivityStatus = "connecting" | "live" | "reconnecting" | "ended";

export interface StepActivityState {
  records: Activity[]; // ascending by seq, currently loaded
  status: StepActivityStatus;
  hasEarlier: boolean;
}

export interface StepActivity extends StepActivityState {
  loadEarlier(): void;
  expand(seq: bigint): void;
}

export interface StepActivityEngine {
  start(): void;
  stop(): void;
  loadEarlier(): void;
  expand(seq: bigint): void;
  getState(): StepActivityState;
  subscribe(listener: () => void): () => void;
}

interface CreateStepActivityOptions {
  client: Pick<Client<typeof StoreService>, "logs">;
  id: string;
  step: string;
  attempt: bigint;
}

function upsertBySeq(records: Activity[], a: Activity): Activity[] {
  const idx = records.findIndex((r) => r.seq === a.seq);
  if (idx === -1) return [...records, a].sort((x, y) => (x.seq < y.seq ? -1 : x.seq > y.seq ? 1 : 0));
  const next = records.slice();
  next[idx] = a;
  return next;
}

// createStepActivity is the plain, framework-free state machine (watch.ts's
// createMillWatch is the precedent): a hand-rolled hook drives a Connect-ES
// server stream by hand the same way, reusing only its two idioms (an
// AbortController per connection attempt, and jittered exponential backoff
// on a drop) — not its Context/useSyncExternalStore machinery, which exists
// only because exactly one WatchRuns stream must ever be open for the whole
// app. Logs has no such constraint: it is scoped to one step attempt.
export function createStepActivity({ client, id, step, attempt }: CreateStepActivityOptions): StepActivityEngine {
  // hasEarlier starts true: a tail+follow stream has no frame marking where
  // the initial tail ends and live-appended records begin, so there is no
  // wire signal to confirm "more before" from up front. loadEarlier() is
  // what turns this false, once a page comes back shorter than PAGE.
  let state: StepActivityState = { records: [], status: "connecting", hasEarlier: true };
  let stopped = true;
  let controller: AbortController | undefined;
  let backoff = BACKOFF_BASE_MS;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  // The attempt's own step_run_id and the last seq seen on the follow
  // stream — set only from stream frames, never from a loadEarlier/expand
  // one-shot call, since those can carry seqs earlier than the tail.
  let resume: { stepRunId: string; seq: bigint } | undefined;
  const listeners = new Set<() => void>();

  function setState(next: Partial<StepActivityState>) {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  }

  function appendStreamFrame(a: Activity) {
    resume = { stepRunId: a.stepRunId, seq: a.seq };
    setState({ records: upsertBySeq(state.records, a) });
  }

  function mergeRecords(extra: Activity[]) {
    let records = state.records;
    for (const a of extra) records = upsertBySeq(records, a);
    setState({ records });
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        resolve();
      }, ms);
    });
  }

  async function handleDrop() {
    const jitter = backoff * BACKOFF_JITTER * (Math.random() * 2 - 1);
    const delay = Math.max(0, backoff + jitter);
    backoff = Math.min(backoff * 2, BACKOFF_CAP_MS);
    await sleep(delay);
  }

  async function run(signal: AbortSignal) {
    while (!stopped) {
      try {
        const req = resume === undefined
          ? { id, step, attempt, tail: TAIL, follow: true }
          : { id, step, attempt, follow: true, after: { stepRunId: resume.stepRunId, seq: resume.seq } };
        let first = true;
        for await (const response of client.logs(req, { signal })) {
          if (response.frame.case === "activity") {
            appendStreamFrame(response.frame.value);
            if (first) {
              first = false;
              backoff = BACKOFF_BASE_MS;
              setState({ status: "live" });
            }
          }
        }
        if (stopped) return;
        // The server closed the stream on its own: for a step-scoped
        // follow request, the only reason is the attempt leaving running.
        // Docs/domain-model.md: RunEnd never arrives here, so this is the
        // only signal the hook gets, and it does not reopen.
        setState({ status: "ended" });
        return;
      } catch {
        if (stopped) return;
        setState({ status: "reconnecting" });
        await handleDrop();
      }
    }
  }

  async function collect(req: { id: string; step: string; attempt: bigint; before?: { stepRunId: string; seq: bigint }; after?: { stepRunId: string; seq: bigint }; limit: bigint }): Promise<Activity[]> {
    const out: Activity[] = [];
    for await (const response of client.logs(req)) {
      if (response.frame.case === "activity") out.push(response.frame.value);
    }
    return out;
  }

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      controller = new AbortController();
      void run(controller.signal);
    },
    stop() {
      stopped = true;
      controller?.abort();
      controller = undefined;
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    },
    loadEarlier() {
      if (!resume || state.records.length === 0) return;
      const before = { stepRunId: resume.stepRunId, seq: state.records[0].seq };
      void collect({ id, step, attempt, before, limit: PAGE }).then((earlier) => {
        mergeRecords(earlier);
        setState({ hasEarlier: BigInt(earlier.length) === PAGE });
      });
    },
    expand(seq: bigint) {
      if (!resume) return;
      const after = { stepRunId: resume.stepRunId, seq: seq - 1n };
      void collect({ id, step, attempt, after, limit: 1n }).then((whole) => mergeRecords(whole));
    },
    getState() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// The one place a step page mounts an engine: local state, torn down and
// rebuilt whenever the attempt identity changes (the attempt switcher keeps
// the same StepDetail mounted across step_run_ids — no route remount).
export function useStepActivity(
  client: Pick<Client<typeof StoreService>, "logs">,
  args: { id: string; step: string; attempt: bigint },
): StepActivity {
  const [state, setState] = useState<StepActivityState>({ records: [], status: "connecting", hasEarlier: true });
  const engineRef = useRef<StepActivityEngine | undefined>(undefined);

  useEffect(() => {
    const engine = createStepActivity({ client, id: args.id, step: args.step, attempt: args.attempt });
    engineRef.current = engine;
    setState(engine.getState());
    const unsubscribe = engine.subscribe(() => setState(engine.getState()));
    engine.start();
    return () => {
      unsubscribe();
      engine.stop();
      engineRef.current = undefined;
    };
  }, [client, args.id, args.step, args.attempt]);

  return {
    ...state,
    loadEarlier: () => engineRef.current?.loadEarlier(),
    expand: (seq: bigint) => engineRef.current?.expand(seq),
  };
}
