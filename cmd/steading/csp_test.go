package main_test

import (
	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"github.com/ivy/steading/internal/server"
)

var _ = Describe("the content security policy", func() {
	It("lists exactly the document's two service values, in local mode", func() {
		doc := server.NewDocument(localConfig())
		Expect(server.CSP(doc)).To(Equal(
			"default-src 'self'; connect-src /mill /dagger; frame-ancestors 'none'",
		))
	})

	It("lists exactly the document's two service values, in tailnet mode", func() {
		doc := server.NewDocument(tailnetConfig())
		Expect(server.CSP(doc)).To(Equal(
			"default-src 'self'; connect-src https://mill.tail1234.ts.net https://dagger.tail1234.ts.net; frame-ancestors 'none'",
		))
	})
})
