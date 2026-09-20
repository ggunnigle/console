---
status: accepted
date: 2026-09-13
---

# The browser talks to each service directly, and identity is the transport's

## Context and Problem Statement

Steading renders two services, dagger and mill, that each resolve a caller's identity from the transport it arrived on: a unix peer's uid on a socket, a tailnet node through tsnet's `WhoIs`, and later a bearer or OIDC subject over HTTPS ([dagger ADR-002](https://github.com/ivy/dagger/blob/main/docs/adrs/002-connect-rpc-is-the-only-door.md)). A browser on the operator's laptop has to reach both. Does it reach them directly, or through something steading runs?

## Decision Drivers

- Dagger's trust boundary: every write carries a transport-resolved principal the client cannot forge, and an agent never holds a credential ([dagger core principle 9](https://github.com/ivy/dagger/blob/main/docs/core-principles.md))
- Mill's role table resolves `operator` and `reader` from the caller, not from a claim
- The operator's laptop is already a tailnet node with a `user` principal seeded in dagger
- Stronger authentication is the services' third identity rung, planned, and the console should inherit it rather than pre-empt it
- A single-user laptop deployment, where both services listen on unix sockets, is a stated second target

## Considered Options

1. Direct: each service serves its Connect handlers on the tailnet; the browser calls each, and the console binary serves only the bundle
2. A reverse proxy or backend-for-frontend in the console binary that dials the services' unix sockets and answers the browser
3. A steading service principal that acts on the operator's behalf with delegation

## Decision Outcome

Chosen option: **direct**, because it is the only option under which the principal the services see is the person at the browser. Over the tailnet, each service runs its own tsnet node and resolves the laptop's node to the operator's principal, exactly as `dg` on the laptop already does. Nothing new is trusted.

On the laptop the two services listen on unix sockets, and the console binary proxies to them from loopback. That is not the rejected proxy: the binary runs as the user, the peer uid the services see is the user's, and no identity is laundered. The rule is that steading never sits where its own identity would replace the caller's.

Two measures make direct access safe in a browser, and both are load-bearing rather than hygiene:

- **CORS is the write boundary.** A tailnet node identifies the machine, so any page open on the laptop is authenticated as the operator. Each service allows exactly the console's origin. Every Connect POST preflights because of its content type and protocol header, so the allowlist covers every write, provided each service also requires the `Connect-Protocol-Version` header so no POST can be shaped as a simple request. A Connect GET carries the protocol version in its query string and never preflights, but a GET is a read, and without the allowlist's header the browser refuses to hand its response to the page.
- **A content security policy** on the bundle names the two service origins under `connect-src` and nothing else, so a compromised dependency cannot exfiltrate.

### Consequences

- **Good**: No new principal, no new credential, no new policy. Mill's role table and dagger's Rego decide what the console may do, per call.
- **Good**: Stronger authentication arrives by the services adding a resolver, and the console picks it up without a change of shape.
- **Good**: The laptop mode is the same bundle against the same contracts.
- **Bad**: Mill has no tailnet transport today. Adding one, and a resolver from tailnet node to role, is a prerequisite filed in mill's epic.
- **Bad**: The browser holds connections to two origins and the console has to converge their streams; a proxy would have hidden that.
- **Neutral**: The console's own origin needs TLS so that its page and its `connect-src` targets are all HTTPS; tsnet's `ListenTLS` provides it.

## Rejected Options

### A reverse proxy or backend-for-frontend

The console binary dials the sockets and speaks to the browser.

- **Good**: One origin, no CORS, and streams converge server-side.
- **Bad**: On the tailnet the binary is the principal. Every write to dagger would be attributed to steading, and the operator's identity would be a claim in a header, which dagger's provenance principle exists to refuse.
- **Bad**: Mill's `operator` role would belong to the proxy, and every browser it serves would hold it.

### A steading service principal with delegation

Register the console as a principal and let it act for the operator under a server-known grant.

- **Good**: Attribution survives; dagger supports delegation.
- **Bad**: It adds a credential the console has to hold and rotate, in a browser, to solve a problem the transport already solves for the one operator this console serves. Revisit if a second person needs the console before the services grow OIDC.

## More Information

Depends on mill gaining a tsnet transport and a tailscale-to-role resolver, filed in the mill epic. Related: [002](002-one-artifact-two-deployments.md) for the laptop mode.
