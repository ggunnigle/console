package steading_test

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"
	"github.com/onsi/gomega/gexec"
)

// The package is what a host installs with no checkout and no build tools,
// so what it carries is the contract: the binary alone, its unit, and its
// account fragment. bsdtar reads an rpm's payload on any host, so no rpm
// toolchain is needed to check one.
var _ = Describe("The package", Label("unit", "slow"), Ordered, func() {
	var dir, rpm, version string
	var before []string

	// entryNames is every name make writes into dir, watched for what
	// make package adds beyond dist/.
	entryNames := func(dir string) []string {
		GinkgoHelper()
		entries, err := os.ReadDir(dir)
		Expect(err).NotTo(HaveOccurred())
		names := make([]string, len(entries))
		for i, entry := range entries {
			names[i] = entry.Name()
		}
		return names
	}

	BeforeAll(func() {
		dir = checkout()
		before = entryNames(dir)

		By("when make version runs")
		versionSession := makeTarget(dir, "version", "-s")
		Expect(versionSession).To(gexec.Exit(0))
		version = strings.TrimSpace(string(versionSession.Out.Contents()))

		By("when make package PACKAGE_ARCHES=arm64 runs")
		Expect(makeTarget(dir, "package", "PACKAGE_ARCHES=arm64")).To(gexec.Exit(0))

		By("then dist/ holds exactly one arm64 rpm")
		matches, err := filepath.Glob(filepath.Join(dir, "dist", "steading-*.aarch64.rpm"))
		Expect(err).NotTo(HaveOccurred())
		Expect(matches).To(HaveLen(1), "one arm64 rpm")
		rpm = matches[0]
	})

	// list is every path the rpm installs.
	list := func(rpm string) []string {
		GinkgoHelper()
		out, err := exec.Command("bsdtar", "-tf", rpm).Output()
		Expect(err).NotTo(HaveOccurred())
		return strings.Split(strings.TrimSpace(string(out)), "\n")
	}

	It("carries exactly the binary, the unit, and the account fragment — nothing under /etc", func() {
		Expect(list(rpm)).To(ConsistOf(
			"/usr/bin/steading",
			"/usr/lib/systemd/system/steading.service",
			"/usr/lib/sysusers.d/steading.conf",
		))
	})

	It("writes nothing outside the checkout but dist/", func() {
		after := entryNames(dir)
		Expect(after).To(ConsistOf(append(append([]string{}, before...), "dist")))
	})

	It("packages a binary whose linked version matches make version", func() {
		payload, err := exec.Command("bsdtar", "-xOf", rpm, "/usr/bin/steading").Output()
		Expect(err).NotTo(HaveOccurred())
		bin := filepath.Join(dir, "steading-from-rpm")
		Expect(os.WriteFile(bin, payload, 0o755)).To(Succeed())

		session, err := gexec.Start(exec.Command(bin, "version"), GinkgoWriter, GinkgoWriter)
		Expect(err).NotTo(HaveOccurred())
		Eventually(session).Should(gexec.Exit(0))
		Expect(string(session.Out.Contents())).To(Equal("steading version " + version + "\n"))
	})
})
