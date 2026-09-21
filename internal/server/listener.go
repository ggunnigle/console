package server

import (
	"context"
	"fmt"
	"net"

	"tailscale.com/tsnet"
)

// Listener is how the binary gets a net.Listener to serve its handler on:
// a loopback TCP bind in local mode, a tsnet node in tailnet mode. The two
// are never both live, and only LocalListener.Listen is exercised by
// specs — TailnetListener.Listen joins a real tailnet and is proven by
// construction, not by calling it. docs/adrs/002.
type Listener interface {
	Listen(ctx context.Context) (net.Listener, error)
	Close() error
}

// NewListener picks the Listener cfg's mode calls for. cfg must already
// have passed Config.Validate.
func NewListener(cfg Config) Listener {
	switch cfg.Mode {
	case Tailnet:
		return &TailnetListener{Hostname: cfg.Hostname, StateDir: cfg.TSNetDir}
	default:
		// Local is the only other value Config.Validate accepts.
		return &LocalListener{Addr: cfg.Listen}
	}
}

// LocalListener binds loopback TCP.
type LocalListener struct {
	Addr string
}

func (l *LocalListener) Listen(_ context.Context) (net.Listener, error) {
	ln, err := net.Listen("tcp", l.Addr)
	if err != nil {
		return nil, fmt.Errorf("server: listen on %s: %w", l.Addr, err)
	}
	return ln, nil
}

func (l *LocalListener) Close() error { return nil }

// TailnetListener joins the tailnet as a node named Hostname and listens on
// it. StateDir empty leaves tsnet to choose a directory under the user's
// config directory named after the binary.
type TailnetListener struct {
	Hostname string
	StateDir string

	ts *tsnet.Server
}

func (l *TailnetListener) Listen(ctx context.Context) (net.Listener, error) {
	l.ts = &tsnet.Server{Hostname: l.Hostname, Dir: l.StateDir}
	if _, err := l.ts.Up(ctx); err != nil {
		return nil, fmt.Errorf("server: join tailnet as %q: %w", l.Hostname, err)
	}
	ln, err := l.ts.Listen("tcp", ":80")
	if err != nil {
		return nil, fmt.Errorf("server: listen on tailnet: %w", err)
	}
	return ln, nil
}

func (l *TailnetListener) Close() error {
	if l.ts == nil {
		return nil
	}
	return l.ts.Close()
}
