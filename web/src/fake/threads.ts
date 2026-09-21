// What thicket would hold for an inbox item: the thread named by the
// subject node's context id. Steading stores none of this; the page asks
// thicket for the thread on open and shows it. Two threads are seeded to
// show the two shapes: one that reached a decision and acted, one that
// stopped short and waits for the person to come back.
import { ago } from "./synth";

export type Turn =
  | { role: "person" | "agent"; text: string; at: string }
  // The agent's proposed result, held as shared state while it is being
  // shaped. What completes the gate when the person says so.
  | { role: "draft"; title: string; body: string; at: string }
  // A verb the agent called on a service as the person. Shown as the
  // request it was, with the wait, until the stream confirms it.
  | { role: "action"; verb: string; target: string; as: string; request_id: string; status: "requested" | "confirmed"; at: string };

export const contexts: Record<string, string> = {
  "dagger#7": "8c2d5a0e-3b1f-4d7e-9a6c-0f1e2d3c4b5a",
  "steading#19": "1b9e7c3d-52a4-4f0b-8d6e-7a8b9c0d1e2f",
  "steading#15": "6f0a1b2c-9d8e-4c7b-a6f5-e4d3c2b1a0f9",
  "steading#21": "0a9b8c7d-6e5f-4a3b-92c1-d0e9f8a7b6c5",
};

export const threads: Record<string, Turn[]> = {
  "dagger#7": [
    { role: "person", at: ago(1440 + 40), text: "Neither for now. Subscriptions live with the steading binary, beside its TLS state. Mill's notify command just calls into it." },
    { role: "agent", at: ago(1440 + 39), text: "That keeps mill out of it and makes the subscription transport state, which is the argument for putting it there. The tray app on the laptop would read the same streams, so the binary is the one notifier in both modes.\n\nHere is what I would complete the gate with. It is what the decomposition reads." },
    { role: "draft", at: ago(1440 + 39), title: "Result for dagger#7", body: "**Push subscriptions live with the steading binary.** They are a device's address, not a fact about the factory, so they sit in the binary's config directory beside its TLS state and never in either service.\n\n- The bundle registers a service worker and posts its subscription to the binary.\n- The binary holds the VAPID key pair and tails `WatchEvents` and `WatchRuns`; a ready gate or a parked run is a push to every subscription, deep-linked to `/inbox?item=`.\n- Mill's notify command is not involved. The tray app (M3) subscribes to the same streams in local mode.\n\nDecompose the notification epic against this." },
    { role: "person", at: ago(1440 + 31), text: "Yes. Send it." },
    { role: "action", at: ago(1440 + 31), verb: "complete", target: "dagger#7", as: "ivy@sunbeam", request_id: "01M30T4Q8N2XK7VJ0R9E1PZW5A", status: "requested" },
  ],
  "steading#19": [
    { role: "person", at: ago(70), text: "Why is the tree dirty after commit?" },
    { role: "agent", at: ago(69), text: "The session ran `make gen` against the pin in `buf.gen.yaml`, which moved in `fe092ee`, and committed everything but `store_pb.ts`. Three retries of `clean-tree` saw the same file each time because nothing between them touched it; the retry is the same check, not a revise.\n\nTwo ways out. **Resume** continues at `clean-tree` with attempts reset, and the check will fail the same way unless the session is told to stage the file, so I would send a note with it. **Restart** costs the implement session and buys nothing here.\n\nI'd resume with this:" },
    { role: "draft", at: ago(69), title: "Note for the step that resumes", body: "`web/src/gen/mill/v1/store_pb.ts` is regenerated from the pinned proto and belongs in the commit. Stage it and amend `7e91f03`; do not add it to `.gitignore`." },
    { role: "agent", at: ago(69), text: "Say the word and I resume it with that note, as you. Or tell me what to change." },
  ],
};
