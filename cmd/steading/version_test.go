package main_test

import (
	"bytes"
	"context"
	"io"
	"os/exec"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"
	"github.com/onsi/gomega/gexec"

	steading "github.com/ivy/steading/cmd/steading"
)

var _ = Describe("the version verb", func() {
	It("prints the version and exits 0 before any serve flag is parsed", func() {
		var stdout bytes.Buffer
		code := steading.Run(context.Background(), []string{"version"}, &stdout, io.Discard, nil)
		Expect(code).To(Equal(0))
		Expect(stdout.String()).To(Equal("steading version dev\n"))
	})

	// The Makefile links this same symbol with a git-derived string;
	// package_test.go proves that path once more end to end through the
	// real rpm. This is the fast, every-`make test` half of that proof.
	It("prints the linked version when built with the Makefile's ldflags", func() {
		bin, err := gexec.Build("github.com/ivy/steading/cmd/steading",
			"-ldflags", "-X github.com/ivy/steading/internal/version.version=1.2.3-spec")
		Expect(err).NotTo(HaveOccurred())
		defer gexec.CleanupBuildArtifacts()

		session, err := gexec.Start(exec.Command(bin, "version"), GinkgoWriter, GinkgoWriter)
		Expect(err).NotTo(HaveOccurred())
		Eventually(session).Should(gexec.Exit(0))
		Expect(string(session.Out.Contents())).To(Equal("steading version 1.2.3-spec\n"))
	})
})
