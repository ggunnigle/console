package main_test

import (
	"os"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"github.com/ivy/steading/internal/server"
)

// localConfig and tailnetConfig are complete, valid configs for their mode.
// Specs that need a variant copy the result and override the field they're
// testing.
func localConfig() server.Config {
	return server.Config{
		Mode:         server.Local,
		Name:         "steading",
		Listen:       "127.0.0.1:0",
		MillSocket:   "/tmp/mill.sock",
		DaggerSocket: "/tmp/dagger.sock",
	}
}

func tailnetConfig() server.Config {
	return server.Config{
		Mode:           server.Tailnet,
		Name:           "steading",
		Hostname:       "steading",
		MillHostname:   "mill.tail1234.ts.net",
		DaggerHostname: "dagger.tail1234.ts.net",
	}
}

// tempSocketDir is a fresh directory for the caller's unix sockets, removed
// when the spec ends.
func tempSocketDir() string {
	dir, err := os.MkdirTemp("", "steading-test")
	Expect(err).NotTo(HaveOccurred())
	DeferCleanup(func() { _ = os.RemoveAll(dir) })
	return dir
}
