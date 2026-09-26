---
status: accepted
date: 2026-09-13
---

# Clients are generated from pinned upstream protos and speak canonical JSON

## Context and Problem Statement

Steading consumes two Connect contracts, `dagger.v1` and `mill.v1`, each owned by another repository and each still moving. How does the console obtain types and clients, how does it track upstream, and which wire encoding does the browser use?

## Decision Drivers

- The console must never restate a contract by hand (principle 3)
- Agents work this repository in parallel worktrees and need a reproducible build from a fresh checkout, with no sibling checkouts assumed
- Mill vendored a copy of dagger's protos and drifted; the console must not repeat that
- Dagger's JSON wire emitted non-canonical short enum names until its codec was moved to the presentation layer; the console depends on that fix
- Visibility is the point of the console, and a readable network tab is part of it

## Considered Options

1. buf `git_repo` inputs pinned to a commit of each upstream, generating with protoc-gen-es and protoc-gen-connect-query into a committed `gen/` directory; JSON transport
2. Directory inputs pointing at sibling checkouts of dagger and mill
3. A published npm package per service, built and versioned by each upstream
4. The same generation, but the binary protobuf transport

## Decision Outcome

Chosen option: **pinned git inputs, committed generated code, JSON transport**.

`buf.gen.yaml` names each upstream by repository URL and commit, filtered to that service's proto directory. `make generate` regenerates; a `make bump-protos` task advances the pins and regenerates; `make lint` refuses generated code that lags its pins. The commit that advances a pin is the commit that names what changed in the contract, so drift is a diff a reviewer reads rather than a surprise a screen shows.

The transport is JSON, which Connect-ES parses into the same generated types as binary. What the console sends is what an agent would send by hand, a bug reproduces with curl, and Playwright traces are legible. Idempotent queries use GET where Connect permits it, so the browser caches them and devtools filters them. Switching to binary later is one transport option.

### Consequences

- **Good**: A fresh worktree builds with no other checkout present. Two agents on two nodes generate identical code from the same pins.
- **Good**: Every contract change reaches the console as a reviewed diff of generated code.
- **Bad**: Bumping is manual, and a screen can be built against a stale pin. The bump task prints the upstream log between the pins so the reviewer sees what moved.
- **Bad**: JSON is larger than binary, and dagger's responses echo requests at up to 215× ([dagger review §1](https://github.com/ivy/dagger/blob/main/AGENT_REVIEW.md)). That is a server-side shape to fix in dagger, not a reason to make the client opaque.
- **Neutral**: The console depends on dagger emitting canonical proto-JSON enums, which is the first node of dagger's epic.

## Rejected Options

### Sibling checkout inputs

- **Good**: Zero-latency iteration when editing a proto and a screen together.
- **Bad**: The build depends on the state of a directory the repository does not control. Parallel worktrees would generate different code from different sibling states, and a fresh clone would not build.

### A published npm package per upstream

- **Good**: The standard shape for a consumed contract.
- **Bad**: Neither upstream has a release yet, and both say their contracts move with the design until one exists. A package would be a release process built to serve one consumer, before either service has tagged a version.

### Binary transport

- **Good**: Smaller payloads; no dependency on the JSON codec fix.
- **Bad**: Every request and response is opaque in devtools and in traces, and the console's reason to exist is visibility. Binary can be switched on per transport once size is the measured problem.

## More Information

Depends on dagger's codec refactor, filed as the first node of the dagger epic. The bump task is in `Makefile`.

The graph service has since been renamed: `dagger.v1` is now `skift.v1`, served by [skift](https://github.com/steading-ai/skift). Its pin is no longer a `git_repo` ref in `buf.gen.yaml` but a `require github.com/steading-ai/skift` in `go.mod`, the same pin mill carries (`tools.go` keeps it in the module graph), and `make gen-protos` generates from that module's `proto/` directory in the module cache. mill's pin stays a `git_repo` ref in `buf.gen.yaml`. The decision is unchanged: pinned commits, committed generated code, JSON transport.
