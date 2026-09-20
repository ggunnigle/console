---
title: The binary serves the bundle in local and tailnet mode
kind: task
priority: p1
parent: epic
labels:
- binary
- go
number: 2
---

## Context

`docs/architecture.md` §Two pieces, §Request path (both), §The runtime document and §Security; `docs/adrs/002-one-artifact-two-deployments.md`. One Go binary embeds `web/dist`, serves it and `GET /config.json`, and in local mode proxies `/mill/*` and `/dagger/*` to the services' unix sockets so the peer uid the services see is the user's. In tailnet mode it is a tsnet node serving static files and the document, and the proxy is not registered. The bundle learns the service addresses from the document, never from a build. `cmd/steading` does not exist today.

Tailnet mode is deployable only once both services enforce the CORS allowlist and `Connect-Protocol-Version` (§Security); this node builds it and tests it, and the README says it is not the deployed mode yet.

## Deliverables

- `cmd/steading/main.go` and a package under `internal/` (or beside `main`) for: flags `--mode local|tailnet`, `--listen` (local), `--mill-socket`, `--dagger-socket`, `--tsnet-dir`, `--hostname` (tailnet); `embed` of `web/dist`; `/config.json` with `mode`, `name`, `services.mill`, `services.dagger` (`/mill`, `/dagger` in local mode; the two tsnet hostnames in tailnet mode); a reverse proxy per prefix over `net.Dial("unix", …)` registered only in local mode; the CSP header `default-src 'self'; connect-src <the same two values>; frame-ancestors 'none'` generated from the document's values.
- A `Makefile` target building `web/dist` then the binary; `make check` runs `go test ./...` with Ginkgo.
- Ginkgo specs in `cmd/steading` for: the document in each mode; the proxy present in local mode and absent in tailnet mode (a request to `/mill/x` in tailnet mode is 404, not a dial); the CSP's `connect-src` equal to the document's values; a Connect POST through the proxy reaching a unix-socket test server with the request body intact.
- `README.md`: how to run it in local mode against `dg serve` and `mill serve` sockets.

## Acceptance criteria

- [ ] `go build ./cmd/steading && ./steading --mode local --listen 127.0.0.1:0 --mill-socket … --dagger-socket …` serves `/` (the bundle) and `/config.json` with `services.mill == "/mill"`.
- [ ] `curl -X POST http://127.0.0.1:PORT/mill/mill.v1.StoreService/Health -H 'content-type: application/json' -d '{}'` against a real `mill serve` socket returns its health document.
- [ ] In tailnet mode, `/mill/*` is not routed and `config.json` carries the two tsnet URLs; a tsnet listener is opened only in that mode (spec uses a fake tsnet server or skips under a label; the seam is explicit).
- [ ] The CSP header on `/` lists exactly the two service values from the document in `connect-src`.
- [ ] `make check` runs the Ginkgo suite and it passes.

## Scenarios

```gherkin
Scenario: The proxy is the local-mode boundary
  Given the binary in local mode with both sockets
  When the bundle POSTs to /mill/mill.v1.StoreService/Status
  Then mill serve receives it on its unix socket with the caller's uid, and the response reaches the browser unchanged
```

## Notes

- Do not put a base URL anywhere in `web/`. The bundle reads `/config.json` before its first render (`web/src/services/config.ts`, this node adds it) and the two service modules take their transport from it.
- The same lint and hook tooling as dagger and mill (`golangci-lint`, `hk`) per `docs/adrs/005`; copy their configs rather than inventing one.
- Copying the socket paths from `mill.toml` is tempting and wrong: the binary is told where the sockets are, as the CLIs are.
