---
status: accepted
date: 2026-09-13
---

# One artifact serves the tailnet and the laptop

## Context and Problem Statement

Steading serves an operator's tailnet today and a single user's laptop later, where dagger and mill run under one account on unix sockets and the console is wrapped as a desktop app with a tray. The two deployments differ in transport, origin, and how the browser reaches the services. How many artifacts is that?

## Decision Drivers

- The laptop deployment is a stated target, and building for it later would fork the bundle
- ADR-001 forbids the console proxying where it would become the principal, and permits it where it is the same principal
- The bundle must not know service addresses at build time, or every environment is a rebuild
- Electron and a tray are later; the shape they need has to exist now

## Considered Options

1. One Go binary embedding one bundle, with two modes selected at start: `tailnet` and `local`
2. Two builds, one per deployment, sharing source
3. No binary on the tailnet: Tailscale Serve for the static bundle, and the binary only for the laptop

## Decision Outcome

Chosen option: **one binary, two modes**.

In **tailnet mode** the binary is a tsnet node serving the bundle over TLS, and the browser talks to dagger and mill on their own tsnet nodes. In **local mode** the binary listens on loopback, serves the bundle, and proxies two path prefixes to the services' unix sockets as the user it runs as. Electron later opens a window on loopback and adds a tray; nothing in the bundle changes.

The bundle learns its environment from a **runtime configuration document** the binary serves at a fixed path: the origin of each service, the mode, and the name to show. In tailnet mode the origins are the services' tailnet hostnames; in local mode they are the binary's own origin with a prefix. The content security policy's `connect-src` is generated from the same document, so the two cannot disagree.

### Consequences

- **Good**: One build, one test suite, one release. The laptop mode is exercised by the browser suite from day one because it is the cheaper one to start in a test.
- **Good**: Electron is a wrapper, not a port.
- **Bad**: The binary carries a proxy it must not enable in tailnet mode. The mode is one flag and the proxy is registered only under `local`; a spec asserts the tailnet mux has no proxy routes.
- **Neutral**: The tailnet binary is a third tsnet node on the tailnet. That is the pattern dagger set and mill is adopting, and one more node is cheaper than one exception.

## Rejected Options

### Two builds sharing source

- **Good**: Each build carries only what it needs.
- **Bad**: Every screen has to be tested twice, and the first feature that works in one build and not the other is a permanent fork.

### Tailscale Serve for the bundle

- **Good**: No binary on the tailnet at all; one config line serves a directory.
- **Bad**: It makes the tailnet and laptop deployments different shapes from the first day, which is the fork this ADR exists to prevent. The binary is a few dozen lines around `embed` and tsnet, and it is the same lines the laptop needs.

## More Information

The runtime document's shape is in `docs/architecture.md`. Related: [001](001-the-browser-talks-to-each-service.md).
