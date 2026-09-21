// Package server builds the HTTP handler and the listener steading serves
// it on, in either of the binary's two modes. See docs/architecture.md
// §Two pieces, §Request path (both), §The runtime document and §Security,
// and docs/adrs/002-one-artifact-two-deployments.md.
package server

import "fmt"

// Mode is which of the two deployments the binary is serving.
type Mode string

const (
	// Local is loopback HTTP with the two service prefixes proxied to unix
	// sockets, so the peer uid the services see is the user's.
	Local Mode = "local"
	// Tailnet is a tsnet node serving static files and the runtime
	// document; the proxy is not registered.
	Tailnet Mode = "tailnet"
)

// Config is everything the handler and the listener need. Which fields are
// required depends on Mode; NewDocument and NewListener validate that.
type Config struct {
	Mode Mode
	Name string

	// Local mode.
	Listen       string
	MillSocket   string
	DaggerSocket string

	// Tailnet mode. MillHostname and DaggerHostname are the tailnet DNS
	// names of the two services the bundle must reach directly; the binary
	// is told them, as it is told the sockets in local mode.
	TSNetDir       string
	Hostname       string
	MillHostname   string
	DaggerHostname string
}

// Validate checks that Config carries what its Mode requires.
func (c Config) Validate() error {
	switch c.Mode {
	case Local:
		if c.MillSocket == "" {
			return fmt.Errorf("server: --mill-socket is required in local mode")
		}
		if c.DaggerSocket == "" {
			return fmt.Errorf("server: --dagger-socket is required in local mode")
		}
		if c.Listen == "" {
			return fmt.Errorf("server: --listen is required in local mode")
		}
	case Tailnet:
		if c.Hostname == "" {
			return fmt.Errorf("server: --hostname is required in tailnet mode")
		}
		if c.MillHostname == "" {
			return fmt.Errorf("server: --mill-hostname is required in tailnet mode")
		}
		if c.DaggerHostname == "" {
			return fmt.Errorf("server: --dagger-hostname is required in tailnet mode")
		}
	default:
		return fmt.Errorf("server: unknown mode %q, want %q or %q", c.Mode, Local, Tailnet)
	}
	return nil
}
