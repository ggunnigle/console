---
date: 2026-09-20
type: epic
status: filed
project: "[[steading]]"
tags: [steading, mill, activity, run-page]
---

# The run page reads the wire

Mini-PRD. The clickable prototype in `web/` becomes the console's run and step pages on real data: generated clients from pinned protos replace `web/src/fake`, the run page reads mill's `Inspect` through a watch hook that polls until `WatchRuns` exists, the step page consumes mill's `Logs` stream as `docs/activity.md` specifies it, and a Playwright suite drives all of it against real `dg serve` and `mill serve` from the binary in local mode. What that buys is the vision's first sentence made true: an operator watches a run advance and reads its rounds without a reload, and the console has a consumer ready for mill's activity stream the day `mill#14` lands.

## Background

The prototype (`web/`, eight commits on `main`) settled the layout: sidebar and assistant rails, the run as rounds with grid and waterfall views, the stepper, a step page with an attempt switcher, a transcript folded from an `Activity` stream. Every fact it shows comes from `web/src/fake/{run,activity,types}.ts` — hand-written types named after `mill.v1` messages, one run, one scripted live attempt. There is no `web/src/gen`, no `web/src/services`, no `cmd/steading`, and no test of any kind. `docs/architecture.md` §Inside the bundle names all three directories; `docs/adrs/003` says types are generated from pinned upstream protos and nothing is restated by hand; `docs/adrs/006` says every browser test runs against real services. None of that exists yet.

On the wire today (`mill/proto/mill/v1/store.proto`): `Inspect` returns the run summary, its workflow, and every `StepRunDetail` with evidence, session and totals — everything the run page renders. `Status` lists live runs. `Cancel` and `Rerun` are the verbs. `WhoAmI` and `Health` exist. Absent: `WatchRuns`, `ListRuns`, cost buckets, and the activity stream. The activity stream is now specified (`mill/docs/activity.md` at `c045a03`) and filed as five mill nodes: `mill#13` the record and writer (claimed, in progress), `mill#14` the `Logs` RPC, `mill#15` harness fidelity (deltas, thinking, subagents, whole results), `mill#16` seal, `mill#17` retention. `mill#7`, the rendered-bytes `Logs` that `docs/architecture.md` still calls `StreamStepEvents`, is dropped as superseded. The prototype's fake stream and fold were aligned to `c045a03` (`03727b9`) so the transcript already renders the record's shape.

Also filed, and a precondition for any node whose deliverable is a screen: `mill#19` mounts a Playwright MCP server in every skill step's session from the host's configuration, and `stead#1` puts the browser in the machine. An agent working a screen node without one is judging a page it cannot see; the four screen nodes wait on `stead#1`.

Not on the wire and not filed: a scripted harness reachable from a running `mill serve`. `mill/internal/harness/fake` replays events in-process for Go specs; `mill run --skill-override` swaps a skill's prompt but still drives the real model. `docs/roadmap.md` M0 counts "a run for no tokens with its scripted harness" as a precondition and files it against mill, but no mill node carries it. The browser suite cannot exist without it, and neither can CI for this repository.

**Why now.** `mill#14` is one node behind `mill#13`, which mill's own worker is on. When it lands, the only consumer of `Logs` will be `mill logs`; a console that reads it the same week finds the contract's mistakes while they are cheap. Every week the prototype stays on fake data is a week the three views are being judged on a run nobody has watched.

## Goals

1. **Every fact on the run and step pages is the wire's.** The bundle contains no hand-written type that mirrors a proto message and no fixture that stands in for a service.
2. **A run advances on screen without a reload.** Rounds, the stepper and the cards reflect the ledger within one poll interval today and within one event once `WatchRuns` exists, through the same hook.
3. **A running step's transcript fills in live and reads back a month later**, from `Logs`: tail then follow, page up, resume after a dropped connection, expand a cut body.
4. **The verbs work and never lie.** Cancel and rerun are requests; the screen shows the wait until the stream confirms the effect.
5. **The browser suite proves it against real services**, for no tokens, on every push.

## Non-goals

- **Tailnet mode.** Both services still lack the CORS allowlist and the `Connect-Protocol-Version` requirement (`docs/architecture.md` §Security); until they enforce them the console is deployed only in local mode, where the binary's proxy is the boundary. The bundle is mode-agnostic by construction (`docs/adrs/002`), so nothing here forks when tailnet lands.
- **The inbox, home, projects, workers pages.** `docs/roadmap.md` M1 orders them after the run and step pages. They share the shell and the clients this epic builds and are their own decomposition.
- **`WatchRuns`, `ListRuns`, cost buckets, dollars.** Filed against mill (`docs/domain-model.md` §Sources). The watch hook polls `Status` and `Inspect` behind an interface `WatchRuns` will satisfy; the runs index reads `Status`; tokens are labelled as tokens.
- **The assistant drawer on a real thicket.** M4. The drawer keeps its canned adapter and its router-derived context; only the adapter changes later.
- **Retention and seal.** `mill#16` and `#17` change nothing a reader sees except that a compacted body arrives with `truncated` set, which the transcript already renders.

## Requirements

### Types and clients
- **R1** `web/src/gen` is generated by `buf generate` from `buf.gen.yaml` pinning one commit each of `steading-ai/mill` and `steading-ai/dagger`; `make bump-protos` moves the pins and prints what changed.
- **R2** No file outside `web/src/gen` declares an interface or type whose fields mirror a `mill.v1` or `dagger.v1` message. `web/src/fake` is deleted.
- **R3** Each service has one module under `web/src/services/<service>/` exporting its transport (from `/config.json`), its Connect client, its watch hook, and its invalidation rules; a route never constructs a client.

### The binary
- **R4** `cmd/steading` embeds `web/dist`, serves it and `/config.json`, and in local mode proxies `/mill/*` and `/dagger/*` to unix sockets; in tailnet mode the proxy is not registered. The CSP's `connect-src` is generated from the same values as the document.

### Reading
- **R5** The watch hook opens its subscription and takes its position before the screen's first fetch; while `WatchRuns` is absent, "subscription" is a `Status` poll whose first tick completes before the fetch.
- **R6** The run page renders from `Inspect` plus dagger's `GetNode` for the title, and renders with the node's reference alone when dagger is unreachable, naming the service it could not reach.
- **R7** The derivations in `web/src/domain` are pure functions over generated types and pass the paper test's assertions (`docs/paper-test/README.md`) as Vitest specs.

### The stream
- **R8** The step page subscribes to `Logs` with `tail` and `follow` before any other request for the step, and renders records as they arrive.
- **R9** Scrolling above the first rendered record fetches the `limit` records before it with `before`; a body with `truncated` set is fetched whole on demand with `after` and `limit` 1; a stream that ends without `attempt_ended` or `RunEnd` resumes from the last `seq` held with `after`.
- **R10** The fold renders every kind in `docs/activity.md`'s kinds table; an unknown kind renders as its name and its size, never as nothing.
- **R11** The model's text is rendered as Markdown with raw HTML disabled; no code path renders HTML from a record.

### Verbs
- **R12** Cancel and rerun call mill's RPCs with the principal the transport resolves; the button shows the wait from the request until the watch hook observes the run's status change, and shows the service's message when it refuses.

### Testing
- **R13** `web/e2e` runs Playwright against `dg serve`, `mill serve` on a fresh PostgreSQL, and `cmd/steading` in local mode, seeded through the services' own APIs, with mill's scripted harness in place of a model. No response is a fixture and no wire is mocked; the one mocked transport is the watch hook's state-machine unit test.
- **R14** `make check` runs the Go tests, the Vitest specs, and the browser suite, and CI runs `make check`.
- **R15** A node whose deliverable is a screen is not worked until the session working it has a browser (`stead#1`); its body says to look before closing a criterion.

## Design choices

**The prototype is promoted, not rewritten.** Its components, routes and views become the console's; the fake layer is the only thing removed. Rejected: starting `web/` again from the ADR-005 stack "properly". The prototype already is that stack, and what it settled — three views, the round as the spine, the transcript as a fold and not a chat — was settled by looking at it, which a rewrite would have to re-earn. What kills the rewrite specifically: the phone layout and the drawer's router-derived context took three review rounds to get right, and nothing about generated types changes them.

**One watch hook interface, polling behind it until the stream exists.** `useMillWatch()` returns `{ position, invalidate }` and is implemented over a `Status` poll today and `WatchRuns` later; the run page never knows which. Rejected: waiting for `WatchRuns` before building the run page. It is filed and unscheduled, and the page's job — subscribe, fetch, invalidate on change — is identical either way; only the latency differs. Also rejected: a poll inside the page component. Then the swap touches every screen instead of one module, and the subscribe-before-fetch rule (ADR-004) is enforced by convention instead of by the hook's contract.

**The step page speaks `Logs` and nothing else.** `docs/architecture.md` still names `StreamStepEvents(step_run_id, after_seq)`; that RPC was `mill#7` and is dropped. The first node of this epic amends the architecture and the domain model to say `Logs` with a `Cursor`, so every later node cites a document that is right. Rejected: keeping an adapter over both names. There is one wire.

**The transcript is a fold, not a thread.** Text, thinking, calls, results, subagents, checks and verbs render as a log with structure; assistant-ui renders only the drawer. Rejected: assistant-ui for the transcript too. Its thread is message-shaped and would have to be lied to about checks, verbs, heartbeats and attempt boundaries, and the step page would read as a conversation with the operator, which it is not.

**Paging is the server's; the page holds a window.** The step page keeps the records it has rendered and asks for more above with `before` and below with `after`. Rejected: loading an attempt whole and virtualising. A 300-call attempt is ~2 MB raw (`docs/activity.md` §Sizing) and the operator opening a live step wants the last screen, not the first.

**Local mode is the whole backend for this epic.** The suite starts the binary in local mode and the two services on unix sockets. Rejected: a test-only in-process transport. Principle 7 says a test that passes against a fake proves the fake; the proxy is a hundred lines and it is the thing that must work.

**The scripted harness is mill's, and it is a node here because nothing else can proceed without it.** The e2e node depends on a mill node that makes the fake harness reachable from `mill serve` under an acceptance flag. Rejected: driving the suite with `--skill-override` against the real model. It costs tokens on every CI run and its output is not deterministic, so no assertion about a transcript could be stable.

## Spikes

None. The questions this epic needed answered were answered by building the prototype against the spec: whether the fold hierarchy in `docs/activity.md` renders (it does; `03727b9`), whether the run's story is rounds or attempts (rounds; the attempt switcher belongs on the step page), and what the phone needs (a rail becomes a sheet; the stepper becomes a status line). What was read: `docs/*.md`, `docs/adrs/*`, `mill/docs/activity.md` at `c045a03`, `mill/proto/mill/v1/{store,mill}.proto`, `mill/internal/harness/fake/fake.go`, `mill/docs/runbook.md` §The scripted implementer, and `mill#13`–`#17` in dagger.

## Acceptance criteria for the epic

- `grep -rn "interface\|type " web/src --include=*.ts --include=*.tsx | grep -v web/src/gen` names no type whose fields are a `mill.v1` or `dagger.v1` message's; `web/src/fake` does not exist.
- `make check` passes on a clean checkout with podman and mise, and CI runs it on every push.
- A person opens `http://127.0.0.1:PORT/runs/<id>` on a run driven by the scripted harness and sees its rounds, then watches the stepper move to the next step without touching the page.
- On a running step, the transcript shows records arriving; disconnecting `mill serve` and restarting it resumes the stream with no gap and no duplicate, checked by `seq`.
- Clicking cancel on a running run shows a pending state until `Status` reports the run cancelled, and the ledger shows the cancel under the console's principal.
- `docs/architecture.md` and `docs/domain-model.md` name `Logs` and a `Cursor` wherever they named `StreamStepEvents`, and the mill epic's filed references are `mill#14` and `mill#15`.

## Open questions

- **Which dagger serves the console in local mode.** `dg serve` on a unix socket is the architecture's assumption; the mill worker's dagger today is whatever `mill.toml` names. Settled by the binary node reading both socket paths from its own config and `make check` starting both.
- **The poll interval.** Two seconds is the prototype's guess. Settled by the first week of use; it is one constant in the mill service module.
- **Whether the runs index should wait for `ListRuns`.** `Status` lists live runs only. The index shows what `Status` has and says "live runs" in its title until `ListRuns` lands. Settled by that sentence.

## Later

- **Inbox and the gate answered from a phone** — the next decomposition, on this epic's clients and shell; the phone shell is already built.
- **`WatchRuns`** — filed against mill; swaps the hook's implementation, nothing else.
- **Tailnet mode** — waits on CORS and `Connect-Protocol-Version` in both services.
- **Cost with dollars, the burndown** — M2, on `Cost`'s `rate` and `SpendSeries`.
- **Session transcripts richer than the record** — the twin is opaque by design; nothing to do until a reader wants it.

## Work orders

Decomposed as twelve ops — eleven in `steading` (one a grouping node), one in `mill` — under `patches/`, applied 2026-09-20 as `steading#1`–`#11` and `mill#21`. The README there has the shape and the sizing.

## Provenance

Drafted 2026-09-20 from the prototype (`web/` at `dc6f0e5`), `docs/` in this repository, `mill/docs/activity.md` at `c045a03`, `mill/proto/mill/v1`, and dagger nodes `mill#13`–`#17`. The conversation weighed a rewrite of `web/` (rejected: the layout decisions were earned by the prototype), assistant-ui for the transcript (rejected: message-shaped), waiting for `WatchRuns` (rejected: the hook hides the difference), and a real-model browser suite (rejected: tokens and nondeterminism), for the reasons under [[#Design choices]].
