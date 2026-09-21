package main_test

import (
	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"github.com/ivy/steading/internal/server"
)

var _ = Describe("the runtime document", func() {
	It("carries the two relative prefixes in local mode", func() {
		cfg := localConfig()
		Expect(cfg.Validate()).To(Succeed())
		doc := server.NewDocument(cfg)
		Expect(doc.Mode).To(Equal(server.Local))
		Expect(doc.Name).To(Equal("steading"))
		Expect(doc.Services.Mill).To(Equal("/mill"))
		Expect(doc.Services.Dagger).To(Equal("/dagger"))
	})

	It("carries the two tailnet origins in tailnet mode", func() {
		cfg := tailnetConfig()
		Expect(cfg.Validate()).To(Succeed())
		doc := server.NewDocument(cfg)
		Expect(doc.Mode).To(Equal(server.Tailnet))
		Expect(doc.Services.Mill).To(Equal("https://mill.tail1234.ts.net"))
		Expect(doc.Services.Dagger).To(Equal("https://dagger.tail1234.ts.net"))
	})

	It("refuses a local config missing a socket", func() {
		cfg := localConfig()
		cfg.DaggerSocket = ""
		Expect(cfg.Validate()).To(MatchError(ContainSubstring("dagger-socket")))
	})

	It("refuses a tailnet config missing a service hostname", func() {
		cfg := tailnetConfig()
		cfg.DaggerHostname = ""
		Expect(cfg.Validate()).To(MatchError(ContainSubstring("dagger-hostname")))
	})
})
