// Command steading is the console's binary: it embeds the built bundle and
// serves it, in local mode with the unix-socket proxy or in tailnet mode as
// a tsnet node. docs/architecture.md, docs/adrs/002-one-artifact-two-deployments.md.
package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	"github.com/ivy/steading/internal/server"
	"github.com/ivy/steading/internal/version"
	dist "github.com/ivy/steading/web"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
	code := Run(ctx, os.Args[1:], os.Stdout, os.Stderr, nil)
	stop()
	os.Exit(code)
}

// Run parses args and serves until ctx is cancelled. onListen, when not
// nil, is called with the bound address once the listener is up — the
// external test package uses it to learn the port from --listen
// 127.0.0.1:0 and ctx to stop the server deterministically rather than by
// signal.
func Run(ctx context.Context, args []string, stdout, stderr io.Writer, onListen func(addr string)) int {
	if len(args) > 0 && args[0] == "version" {
		_, _ = fmt.Fprintf(stdout, "steading version %s\n", version.Version())
		return 0
	}

	cfg, err := parseFlags(args, stderr)
	if err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		_, _ = fmt.Fprintln(stderr, err)
		return 2
	}
	if err := cfg.Validate(); err != nil {
		_, _ = fmt.Fprintln(stderr, err)
		return 2
	}

	assets, err := fs.Sub(dist.FS, "dist")
	if err != nil {
		_, _ = fmt.Fprintln(stderr, fmt.Errorf("steading: bundle: %w (run `make build` to embed web/dist first)", err))
		return 1
	}
	handler := server.NewHandler(cfg, assets)

	ln := server.NewListener(cfg)
	listener, err := ln.Listen(ctx)
	if err != nil {
		_, _ = fmt.Fprintln(stderr, err)
		return 1
	}
	defer func() { _ = ln.Close() }()
	if onListen != nil {
		onListen(listener.Addr().String())
	}

	log := slog.New(slog.NewTextHandler(stdout, nil))
	log.Info("steading starting", "mode", cfg.Mode, "addr", listener.Addr().String())

	srv := &http.Server{Handler: handler}
	errCh := make(chan error, 1)
	go func() { errCh <- srv.Serve(listener) }()

	select {
	case <-ctx.Done():
		_ = srv.Shutdown(context.Background())
		return 0
	case err := <-errCh:
		if err != nil && err != http.ErrServerClosed {
			_, _ = fmt.Fprintln(stderr, err)
			return 1
		}
		return 0
	}
}

func parseFlags(args []string, stderr io.Writer) (server.Config, error) {
	fs := flag.NewFlagSet("steading", flag.ContinueOnError)
	fs.SetOutput(stderr)

	var mode string
	cfg := server.Config{}
	fs.StringVar(&mode, "mode", string(server.Local), "local or tailnet")
	fs.StringVar(&cfg.Name, "name", "steading", "the name the bundle shows")
	fs.StringVar(&cfg.Listen, "listen", "127.0.0.1:8080", "address to listen on (local mode)")
	fs.StringVar(&cfg.MillSocket, "mill-socket", "", "path of mill's unix socket (local mode)")
	fs.StringVar(&cfg.SkiftSocket, "skift-socket", "", "path of skift's unix socket (local mode)")
	fs.StringVar(&cfg.TSNetDir, "tsnet-dir", "", "directory steading's tailnet node keeps its state in (tailnet mode)")
	fs.StringVar(&cfg.Hostname, "hostname", "", "steading's own name on the tailnet (tailnet mode)")
	fs.StringVar(&cfg.MillHostname, "mill-hostname", "", "mill's tailnet DNS name (tailnet mode)")
	fs.StringVar(&cfg.SkiftHostname, "skift-hostname", "", "skift's tailnet DNS name (tailnet mode)")
	if err := fs.Parse(args); err != nil {
		return server.Config{}, err
	}
	cfg.Mode = server.Mode(mode)
	return cfg, nil
}
