---
date: 2026-09-21
type: epic
status: draft
project: "[[steading]]"
tags: [steading, dagger, mill, thicket, inbox, gates, ag-ui]
---

# The inbox answers

Mini-PRD. `/inbox` becomes the one list of everything in either service that waits on a person, each item carrying the ask, what is waiting behind it, and what answering does; a person answers with a tap where the wire needs no text and through a thicket thread everywhere it does, the thread named by the subject node's context id so it resumes from any device at the same address. The console never composes a result. What that buys is the vision's second question answered on a phone: what needs me, and what happens when I answer.

## Background

`docs/domain-model.md` §Attention already defines the inbox as four derived item kinds (a ready gate, a parked run, the latest failed generation of an open node, an undecodable workflow), their order, and the rule that an item leaves when its cause does. `web/src/routes/inbox.tsx` was a `Placeholder` and `web/src/components/shell/Sidebar.tsx` counted the inbox with the literal `2`. Meanwhile the runs index (`steading#15`, from `docs/epics/the-floor-reads-the-wire.md`) already derives `need = person` in `web/src/domain/explain.ts` for mill's half of the same set, so an inbox that derived its own would be a second answer to one question.

Three facts the Attention table does not hold, found while prototyping against the fleet fixture:

- A run marked `running` whose last attempt was aborted (`worker lost heartbeat`) is nobody's until a person restarts the worker; the runs feed lists it as *stalled* and the inbox did not.
- Mill holds the node when a run fails for a lost sandbox or a selection error (`mill/docs/domain-model.md` §"Run states", `failed`), so the rerun walks into the same failure unless a person also releases the hold; the failed-run item had no unhold.
- Dagger's `Ready` and `ListNodes` require a project today, so gates across the organization were a fan-out. `dagger#1` replaces the required project with one `NodeFilter` whose empty `projects` means every project the principal can read; `mill#20` is blocked on it. The inbox's gate half is then one `Ready` call with `assignee_kind: user`.

On what an answer is: `dg complete` carries a `Result` whose `body` is markdown (`dagger/proto/dagger/v1/dagger.proto` `message Result`). Mill renders every step's prompt from the node's body plus the results of its predecessors (`mill/internal/run/execute.go` `prompt`, via `Inputs`), and a gate blocks the node it asks about, so the gate's result is read by the step that resumes. A denial is a drop with reason `other` and the text as its detail (`mill/internal/dagger/answer.go`), and dagger requires the detail. The person's text is therefore not commentary; it is the one channel from the person to the next session, and a thin one when typed on a phone.

On where a conversation can live: dagger mints a `context_id` on every node, on the wire (`dagger.proto` line 223), documented as travelling unchanged to the agent as the A2A context id. Thicket keeps one Claude Code session per A2A `contextId`, hot or cold, and every surface it has is an A2A client that maps a medium to a context (`thicket/docs/reference.md` §"Session model": Slack thread to `uuidv5(channel:thread_ts)`; the phone bridge likewise). `@assistant-ui/react-ag-ui` (0.0.60) and `@ag-ui/client` (1.0.0) exist, so the console's existing assistant-ui thread can be driven by AG-UI with one runtime.

The prototype at `web/src/components/inbox/`, `web/src/domain/attention.ts`, `web/src/fake/attention.ts` and `web/src/fake/threads.ts` settled the design over four rounds: a feed, a mail-style reader and a one-at-a-time triage were built; the feed was dropped and the other two collapsed into one component at two widths; a text field for the answer was added, then removed in favour of the thread; the decision moved below the thread once the page landed at the bottom on selection.

**Why now.** The demo the roadmap names for M1 is a gate completed from a phone that restarts the run behind it. Every week the inbox is a placeholder, gates reach a person through `dg ready` or not at all, and parked runs sit until someone runs `mill status`. And the inbox is where the thread's shape is decided; designed here first, the drawer on every other screen inherits it instead of the reverse.

## Goals

1. **One list, both services.** What needs a person in dagger and in mill is one list at one address, and it agrees with the runs feed's *needs a person* section by construction.
2. **Every item is answerable from a phone.** The ask is readable whole, the consequence of each verb is stated before it is pressed, and the verb is one tap or one conversation.
3. **The person never writes the result.** A note, a reason, or an answer is said to an agent that writes it, and completes or drops the gate as the person.
4. **A conversation survives leaving.** Coming back to the same URL from any device is the same thread, with nothing stored in the console.
5. **The wait is shown.** A tap or an agent's action is a request until the stream confirms it, and the item leaves only when its cause does.

## Non-goals

- **Read and unread.** An item leaves when its cause does; read state needs a store (`docs/roadmap.md`, deferred forever).
- **A limbo kind.** A node blocked by something that can never finish (a dropped predecessor, an archived project, a hold upstream) is an ask, but deriving it needs the whole graph, and dagger's own domain model calls it "always a bug rather than a state". It is filed against dagger as a derived flag and joins the inbox as a kind when it lands.
- **A text field.** The console never composes a result. A typed note is the worse version of what an agent writes after a conversation, and a denial is a decision worth a written reason. Nobody adds a reason field later.
- **Notifications.** Web Push is feasible (iOS 16.4+ for an installed page, every desktop browser) and needs a service worker, a VAPID key pair, and somewhere to keep each device's subscription. That somewhere is a design of its own; this epic gives the notification an address to land on and no more.
- **The thicket web bridge.** The console's side is one runtime and one component. The bridge that speaks AG-UI to the browser and A2A to agentd is thicket's, and the identity condition under [[#Design choices]] is decided there.
- **A rich editor, tool cards, or generative UI beyond the two cards.** A draft result and an action are the two things the loop needs; anything more waits for a week of use.

## Requirements

### Items

- **R1** The inbox is the union of dagger's ready gates and mill's runs whose derived need is *person* or *stalled*, plus mill's `Status.findings`; a run's membership is decided by the same derivation the runs index uses, so the two never disagree.
- **R2** There are five kinds, in this order: gate, parked run, failed run, stalled run, finding; within a kind, oldest first.
- **R3** A stalled run is a run marked `running` whose current step's latest attempt is not running; it leaves when a worker claims the node again.
- **R4** A failed-run item carries the hold mill placed on its node, if any, and the verb that releases it.
- **R5** A gate no run is behind (an agent asked on its own) is an item with the gate's body as its ask.
- **R6** Gates come from one `Ready` call across every project the principal can read (`dagger#1`); the console fans out to nothing.
- **R7** Each item carries the ask (a gate's body, or a sentence the console can say), the run behind it with its position and cost, the step it continues at once answered, and who filed it.

### Verbs

- **R8** Taps are the verbs the wire takes with no text: approve and deny a gate's run, resume and restart a parked run, rerun a failed run, cancel a stalled run. Deny, drop, and release hold are not taps; they need a written reason and are said to the agent.
- **R9** Every verb states its consequence in the service's terms before it is pressed; a verb that ends something asks for a second press.
- **R10** A pressed verb shows the wait until the stream confirms its effect; the console never guesses the result or removes the item itself.
- **R11** The console sends no `Result` and no drop detail of its own composing. A result reaches dagger from the agent acting as the person, or from a tap that carries a fixed body.

### Thread

- **R12** Every item whose subject is a node has a thread named by that node's context id; a finding has none.
- **R13** The thread is read from thicket on open and rendered inline on the item; the console persists none of it, and the same URL on another device shows the same thread.
- **R14** The thread renders the agent's draft result as a card labelled as what completes the gate, and each verb the agent calls on a service as an action card with the principal, the request id, and the wait.
- **R15** The thread header names the principal the agent acts as and the context id that names the thread.
- **R16** The drawer and the phone's assistant button do not appear on an inbox item; the thread is inline there and would be the same thread twice.

### Layout

- **R17** `/inbox` is the list; `/inbox?item=<gate reference | run id | finding id>` is the selection, and a link or a notification lands on the item.
- **R18** Wide: the list beside the selected item; j, k, and the arrow keys move the selection. Narrow: the list, or with `?item=` the item at full width with position, arrows, and the composer as the bottom bar.
- **R19** Selecting an item lands at the bottom of it; the order is ask, thread, decision, composer, so the thing to press is the first thing seen and the thread reads upward.
- **R20** On a touch screen a horizontal swipe moves between items when it starts away from the screen edge, moves mostly sideways, and did not begin inside an element that scrolls sideways itself. The arrows and the URL remain the reliable path.
- **R21** The sidebar's inbox count is the number of items with a primary verb, derived, never a literal.

## Design choices

**The inbox is a join, not a derivation of its own.** Mill's half is exactly the runs feed's *needs a person* and *stalled* sections; dagger's half is the ready gates. Rejected: a fresh attention derivation over `Status` and `Ready`, which the domain model's table reads as. It would be the second answer to "does this need me", and the first time the two disagreed nobody would know which was wrong.

**Stalled runs and mill's holds are in.** A dead worker is a person's problem on a home server, and a rerun into a held node is a rerun into the same failure. Rejected: keeping the four kinds as written, which left the feed showing a stalled run the inbox denied.

**Holds placed by a person are out.** A hold is a decision already made; it belongs on the project page. A hold placed by mill is an ask, and it rides on the failed-run item. Rejected: a held kind, which would list every parked epic as needing attention it already had.

**The console never composes a result.** Approve, resume, rerun, restart, and cancel are taps. Everything that becomes a body on a node is the agent's, after a conversation in front of the item, and the agent completes or drops the gate as the person. Rejected: a textarea above the taps. The result is read by the next session and by whatever decomposes against it, and a thumb on a phone writes the worse version of what an agent writes from the same conversation. Also rejected: a one-tap deny, because dagger requires a drop detail, and a denial is worth the reason.

**The thread is thicket's, named by the node's context id.** Dagger mints the id; thicket keys a session by it; the console reads the node, gets the id, and asks for the thread. Coming back is opening the same URL. Rejected: a thread the console keeps, which is a store (principle 1) and dies with the device. Also rejected: a thread per gate answered in the drawer, which loses the conversation the moment the screen changes.

**Inline on the inbox, in the drawer elsewhere.** Every subject with a node has the same thread; the inbox shows it inline because there the conversation is the work, and the run page shows it in the drawer because there the work is something else. One component, two placements. Rejected: the drawer everywhere, including the inbox, which puts the decision in a 360-pixel rail beside the thing it decides.

**AG-UI at the console boundary, A2A behind it.** Thicket's front door is A2A and every surface is an A2A client that maps one medium to a context; a web bridge that speaks AG-UI to the browser is that pattern a third time. AG-UI's thread id is the context id, its state events are the draft, its tool events are the action card, and the assistant-ui adapter makes the console's side one runtime. Rejected: A2A directly in the bundle. Fewer parts, but A2A is agent-to-agent shaped, with no state sync and no tool granularity, so the console would grow its own event renderer and the translation would live in the one place thicket keeps it out of.

**The decision is last and the page lands at the bottom.** The newest turn is the state of the conversation; the person catches up from there, and the verb is the first thing seen. Rejected: the decision between the ask and the thread, where it was built, which put the buttons off-screen once a thread had three turns.

**One design at two widths, not two designs.** The reader's detail pane and the triage screen were the same thing; the reader's list and the triage dot strip were the same thing. Rejected after being built: a feed of full cards (long, and the ask competes with every other ask), and a `?v=` switch between three layouts, which was a prototype control that had become an address.

## Spikes

None. What was read: `docs/domain-model.md` §Attention and §Addresses, `docs/vision.md`, `docs/core-principles.md`, `docs/roadmap.md` M1 and M4, `dagger/docs/domain-model.md` §Readiness, §Hold, §Focus and §Lease, `dagger#1`'s body, `dagger/proto/dagger/v1/dagger.proto` (`Result`, `context_id`), `dg complete --help`, `dg drop --help`, `dg unhold --help`, `mill/docs/domain-model.md` §"Run states" and §Gate, `mill/docs/architecture.md` §"Gate steps" and §"The circuit breaker", `mill/internal/run/gate.go`, `mill/internal/run/execute.go` (`prompt`), `mill/internal/dagger/answer.go`, `mill restart --help`, `thicket/README.md`, `thicket/docs/reference.md` §"Session model", and the npm registry for `@assistant-ui/react-ag-ui` and `@ag-ui/client`.

## Acceptance criteria for the epic

- With the scripted run parked, `/inbox` lists its park gate under parked runs with the gate's body rendered whole, and `/runs` lists the same run under *needs a person*; the two counts are equal for every filter.
- A gate filed with `dg create --assignee-kind user` in a second project appears in the inbox with no configuration naming that project.
- Completing a plan gate from a phone by tapping approve shows the wait, and the run advances to `implement` without a reload once the stream confirms.
- Opening `/inbox?item=<gate>` on a second device shows the thread the first device left, from thicket, with nothing in the console's storage.
- An agent-filed gate is completed by the agent as the operator from the inbox thread, and `dg node show` reports the result body the agent wrote and a user principal.
- `grep -rn "textarea" web/src/components/inbox` matches only the composer.
- The sidebar count equals the number of items with a primary verb, and reaches zero with an empty inbox.
- `make check` runs the inbox's Playwright spec against the scripted harness and the attention derivation's Vitest spec against the paper test, and CI is green.

## Open questions

- **Which node names the thread for a run-backed item.** A waiting or parked run has a gate node and a work node; the gate is the ask, so the gate's context id. A failed or stalled run has only the work node, whose context id also names mill's implementer session on mill's host. The two are different agents under different accounts, so they do not collide, but they share a name and someone will assume they share history. Settled by a sentence in the domain model's Thread derivation saying they do not.
- **Whether the AG-UI thread id is the context id or derived from it.** Thicket's Slack bridge uses `uuidv5` of the thread key; the web bridge may pass the id through. Settled by the bridge's proto and read from the console as an opaque string either way.
- **The identity condition.** Thicket runs each agent under its own unix account, and dagger resolves the principal by transport, so an agent under a dedicated account is an agent principal, refused for holds and recorded as the answerer. The agent behind the inbox has to run under the operator's account, or dagger's `on_behalf_of` delegation (documented as not in v1) has to land. Settled by thicket's deployment before the bridge exists; the console shows what dagger records and invents no distinction.
- **Replay on open.** AG-UI covers a run; the thread's history on open is a messages snapshot the bridge assembles from A2A's task history. Settled by the bridge.

## Later

- **Push notifications** to an installed page, from the binary tailing `WatchEvents` and `WatchRuns`, deep-linked to `/inbox?item=`. Waits for a decision on where subscriptions live.
- **The limbo kind**, when dagger serves the flag.
- **The drawer on the run and node pages** driven by the same runtime and thread component, with the subject node's context id.
- **Projects and nodes**, where the person's own holds, focus, and priority live, and where the same thread pattern meets a node that has no ask yet.

## Work orders

Not yet decomposed. The prototype in `web/src/components/inbox/` and the derivation in `web/src/domain/attention.ts` are the design; the domain model's Attention section, a Thread derivation, and an Answering section are the first node's deliverable, and every node after it cites those files.

## Provenance

Drafted 2026-09-21 from the reading under [[#Spikes]] and four rounds of prototyping in the browser at desktop and phone width. The conversation weighed a feed, a reader, and a triage layout and kept one design at two widths; weighed a text field for the answer and rejected it for the agent; weighed the drawer against an inline thread and chose inline on the inbox only; weighed direct A2A against AG-UI and chose AG-UI at the console boundary; and moved the decision below the thread once the page landed at the bottom. Each is under [[#Design choices]] with what killed the alternative.
