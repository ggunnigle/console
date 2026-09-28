package version_test

import (
	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"github.com/ivy/steading/internal/version"
)

var _ = Describe("version", Label("unit"), func() {
	It("is the development placeholder without ldflags", func() {
		Expect(version.Version()).To(Equal("dev"))
	})
})
