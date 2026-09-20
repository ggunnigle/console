# The run page reads the wire

The decomposition of [../docs/epics/the-run-on-the-wire.md](../docs/epics/the-run-on-the-wire.md). Twelve nodes across two dagger projects (with edges into a third, `stead`): eleven in `steading` (one a grouping node), one in `mill`. Frontmatter is the op, the body is the work order. **Nothing here has been applied.**

Agents receive a node body and nothing else, so each body restates what its reader needs and cites files in the repositories — `docs/`, `mill/docs/activity.md`, the protos — never the epic document.

## Before applying

- **A `steading` project must exist in dagger** with that slug; today only `mill` does (`project_list`). A directory whose name is not a project slug is filed against nothing. Its `vcs_url` is `https://github.com/steading-ai/steading`.
- **`mill#14` and `mill#15` are already filed** (by the activity-spec session, 2026-09-20). `step-page` and `step-fidelity` reference them by number; the import resolves `mill#14` to the existing node, not to a file.
- **`stead#1` and `mill#19` are already filed**: a Playwright MCP server mounted in every session (`mill#19`) and the browser in the machine (`stead#1`, blocked by it). The four screen nodes — `run-page`, `run-verbs`, `step-page`, `step-fidelity` — are blocked on `stead#1` so the agent working a screen can look at it. The Playwright *test runner* in `e2e-harness` is a different thing and does not wait: it runs in the checkout, not in the session.
- **`mill/scripted-harness.md` is a mill node in this patch.** It is the unfiled precondition `docs/roadmap.md` M0 counts on, and `e2e-harness` cannot be worked without it. Filing it here puts it in mill's ready set beside `mill#13`; if mill's owner would rather file it themselves, remove the directory and change `e2e-harness`'s `blocked_by` to the number they give it.
- **Two nodes edit `docs/`:** `docs-amend` (architecture, domain model, roadmap) and nothing else. No node touches `docs/adrs/` or `docs/paper-test/`, per `AGENTS.md`.
- **`gen-clients` and `step-page` both run `make bump-protos`.** The first pins today's mill; the second moves the pin to a commit carrying `Logs`. They are sequenced by the graph, not by file conflict.
- **The prototype is the starting point**, not a reference: `web/` at `dc6f0e5` is the bundle these nodes finish. `web/src/fake` is removed across `gen-clients` (types), `run-page` (the run) and `step-page` (the stream).

## The shape

```
docs-amend ──────────────┬── mill-service ──┐
gen-clients ─────────────┤                  │
                         └── domain ────────┼── run-page ──┬── run-verbs
binary ──────────┐                          │              │
mill#scripted-harness ── e2e-harness ───────┤              ├── step-page ── step-fidelity
mill#19 ── stead#1 ─────────────────────────┘              │      ▲              ▲
                                                mill#14 ───┘──────┘   mill#15 ───┘

stead#1 also blocks run-verbs, step-page and step-fidelity (every screen node).
```

All ten `steading` nodes other than `epic` have `parent: epic`, so the grouping node closes when they do.

| Kind | Count |
|---|---|
| `create_node` in `steading` | 11 (`epic`, `docs-amend`, `gen-clients`, `binary`, `e2e-harness`, `domain`, `mill-service`, `run-page`, `run-verbs`, `step-page`, `step-fidelity`) |
| `create_node` in `mill` | 1 (`scripted-harness`) |
| edges to nodes already filed | 6 (`mill#14` → `step-page`, `mill#15` → `step-fidelity`, `stead#1` → each of the four screen nodes) |

**Ready on the first day**: `docs-amend`, `gen-clients`, `binary` in `steading`; `scripted-harness` in `mill`. Four nodes, three of them with no dependency on mill's activity work, which is deliberate: the clients, the binary and the corrected documents are useful before `Logs` exists, and `run-page` needs only what mill serves today.

`run-page` becomes ready when its three `steading` predecessors and `stead#1` are done; `step-page` when `run-page` and `mill#14` are; `step-fidelity` when `step-page` and `mill#15` are. The activity stream gates only the last two; the browser in the machine gates every screen.

## Sizing

One package or cluster each, under eight acceptance criteria and six scenarios. The largest are `e2e-harness`, which stands up PostgreSQL, two services, a worker and the binary per test run, and `step-page`, which carries the four stream behaviours (tail, page, expand, resume) and the deletion of the last fake. `mill-service` is small in code and carries the one permitted mock. `scripted-harness` is the one node in another repository and the one whose author should be mill's owner if they want it; it is here because the graph is dishonest without it.

Session cost: none of these nodes spends tokens in the work itself. `e2e-harness` is the node that makes that true for CI.

## What this proves when it lands

The vision's first paragraph of "The end state", for one run: an operator opens `/runs/<id>` on a real `mill serve`, reads the run as rounds with the reviewer's findings beside the attempt they caused, watches the stepper move without a reload, opens the running step and reads its transcript as it is written, and cancels it from the same page — all from a bundle with no hand-written type and a suite that drove the real services to prove it. And mill's `Logs` has a consumer other than `mill logs`, which is what finds a stream contract's mistakes while they are cheap.
