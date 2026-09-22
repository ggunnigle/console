package main_test

import (
	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"github.com/ivy/steading/internal/server"
)

var _ = Describe("the content security policy", func() {
	It("grants 'self' alone in local mode: the services are same-origin paths, which only 'self' covers", func() {
		doc := server.NewDocument(localConfig())
		Expect(server.CSP(doc)).To(Equal(
			"default-src 'self'; connect-src 'self'; frame-ancestors 'none'",
		))
	})

	It("lists 'self' plus the document's two service origins, in tailnet mode", func() {
		doc := server.NewDocument(tailnetConfig())
		Expect(server.CSP(doc)).To(Equal(
			"default-src 'self'; connect-src 'self' https://mill.tail1234.ts.net https://dagger.tail1234.ts.net; frame-ancestors 'none'",
		))
	})
})
