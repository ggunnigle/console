---
title: Generated clients from pinned mill and dagger protos
kind: task
priority: p1
parent: epic
labels:
- clients
- gen
number: 4
---

## Context

`docs/adrs/003-generated-clients-from-pinned-upstream-protos.md` decides it: types and Connect-ES clients are generated from one pinned commit of each upstream into `web/src/gen`, committed, never edited; nothing in the bundle restates a message by hand. Today `web/src/gen` does not exist and `web/src/fake/types.ts` hand-writes `Run`, `StepRun`, `Evidence`, `Workflow` and `Activity` after `mill.v1`. The prototype's screens import those; later nodes replace the imports, this node produces what they import.

Upstreams: `github.com/steading-ai/mill` (`proto/mill/v1`, and `proto/harness/v1` is not needed by the console) and `github.com/steading-ai/dagger` (`proto/dagger/v1`). Mill's `Activity` and `Logs` messages exist only once `mill#13` and `mill#14` land; pin what exists today and let `step-page` bump.

## Deliverables

- `buf.gen.yaml` at the repository root with `protoc-gen-es` and Connect-ES generation into `web/src/gen`, and `buf.yaml` with two `deps` or two module inputs pinned by commit. The pins are the two commits current on the day this is worked, recorded in the file.
- `make gen-protos` regenerates; `make bump-protos` moves each pin to the upstream's default-branch head, regenerates, and prints the messages, fields and RPCs added and removed (a diff of `buf build --output` descriptors, or of the generated files, is acceptable). `make check` fails when `web/src/gen` is not what `make gen-protos` produces.
- `web/src/gen/mill/v1/*` and `web/src/gen/dagger/v1/*` committed.
- `mise.toml` already pins `buf`; the ES plugins are `pnpm` devDependencies in `web/package.json`.
- `web/src/fake/types.ts` deleted; the prototype's imports moved to `web/src/gen`. Where a fake shape and the proto differ (the fake's `evidence` is a tagged union; the proto's `Evidence` has `kind` and a value), the fake data in `web/src/fake/{run,activity}.ts` is rewritten to the generated shape so the screens still render. The fake data itself stays until `run-page` and `step-page` remove it.
- `README.md` says how to regenerate and how to bump.

## Acceptance criteria

- [ ] `make gen-protos && git diff --exit-code web/src/gen` passes on a clean checkout.
- [ ] `grep -rn "interface \|^type " web/src --include=*.ts --include=*.tsx | grep -v web/src/gen` names no type with a `mill.v1` or `dagger.v1` message's fields; `web/src/fake/types.ts` is gone.
- [ ] `make bump-protos` against an upstream one commit ahead prints at least the name of a moved message or RPC and leaves the pins moved.
- [ ] `pnpm exec tsc -p web/tsconfig.json` passes with the screens importing generated types.
- [ ] `pnpm dev` serves the prototype rendering the same run it rendered before this node.

## Notes

- Connect-ES v2 generates one file per proto with `_pb.ts` suffixes and services as `GenService` descriptors; there is no separate `_connect.ts` in v2. Follow the version the pinned `@connectrpc/connect` uses.
- `docs/adrs/003` allows exactly one place for hand-written shapes: none. If a screen needs a shape the wire lacks, it is a derivation in `web/src/domain` (see `domain`), not a type here.
- Do not pin `main`. A pin is a commit hash.
