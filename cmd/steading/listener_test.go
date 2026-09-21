package main_test

import (
	"context"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"github.com/ivy/steading/internal/server"
)

var _ = Describe("the listener seam", func() {
	It("binds loopback TCP in local mode", func() {
		l := server.NewListener(localConfig())
		Expect(l).To(BeAssignableToTypeOf(&server.LocalListener{}))

		ln, err := l.Listen(context.Background())
		Expect(err).NotTo(HaveOccurred())
		defer func() { _ = ln.Close() }()
		Expect(ln.Addr().String()).NotTo(BeEmpty())
	})

	It("picks a tsnet node in tailnet mode, without joining a real tailnet here", func() {
		l := server.NewListener(tailnetConfig())
		// The seam is explicit: the type alone proves tailnet mode would
		// open a tsnet listener, not a bare TCP one, without this spec
		// ever calling Listen() and joining a real tailnet — that would
		// need network access and an auth key make check has neither.
		Expect(l).To(BeAssignableToTypeOf(&server.TailnetListener{}))
		Expect(l.(*server.TailnetListener).Hostname).To(Equal("steading"))
	})
})
