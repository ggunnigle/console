package steading_test

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"
	"github.com/onsi/gomega/gexec"
)

// rpmArch is nfpm's rpm-arch name for the host's own GOARCH: the only
// architecture a runner can build without a cross toolchain, so it is the
// one this suite packages and inspects. steading's actual guest (arm64) is
// covered separately, by the workflow's own package step.
var rpmArch = map[string]string{"amd64": "x86_64", "arm64": "aarch64"}[runtime.GOARCH]

// The package is what a host installs with no checkout and no build tools,
// so what it carries is the contract: the binary alone, its unit, and its
// account fragment. rpm and rpm2cpio read one without installing it.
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

		arch := runtime.GOARCH
		By("when make package PACKAGE_ARCHES=" + arch + " runs")
		Expect(makeTarget(dir, "package", "PACKAGE_ARCHES="+arch)).To(gexec.Exit(0))

		By("then dist/ holds exactly one " + arch + " rpm")
		matches, err := filepath.Glob(filepath.Join(dir, "dist", "steading-*."+rpmArch+".rpm"))
		Expect(err).NotTo(HaveOccurred())
		Expect(matches).To(HaveLen(1), "one "+arch+" rpm")
		rpm = matches[0]
	})

	// list is every path the rpm installs.
	list := func(rpm string) []string {
		GinkgoHelper()
		out, err := exec.Command("rpm", "-qpl", rpm).Output()
		Expect(err).NotTo(HaveOccurred())
		return strings.Split(strings.TrimSpace(string(out)), "\n")
	}

	// payload returns the contents of one path the rpm installs. rpm2cpio
	// on rpm 4.18 (Ubuntu's) exits 1 after writing the whole archive, so
	// only cpio's exit status is checked; its entry names are absolute
	// there and ./-relative under rpm 6 (Fedora's), so the pattern matches
	// either form. Both commands' stderr goes to GinkgoWriter, so a
	// genuine failure names which tool failed and why.
	payload := func(rpm, path string) []byte {
		GinkgoHelper()
		toCpio := exec.Command("rpm2cpio", rpm)
		toCpio.Stderr = GinkgoWriter
		archive, err := toCpio.StdoutPipe()
		Expect(err).NotTo(HaveOccurred())
		extract := exec.Command("cpio", "-i", "--to-stdout", "*"+path)
		extract.Stdin = archive
		extract.Stderr = GinkgoWriter
		var out bytes.Buffer
		extract.Stdout = &out
		Expect(toCpio.Start()).To(Succeed())
		Expect(extract.Start()).To(Succeed())
		_ = toCpio.Wait()
		Expect(extract.Wait()).To(Succeed())
		Expect(out.Bytes()).NotTo(BeEmpty(), "cpio matched no entry for "+path)
		return out.Bytes()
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
		bin := filepath.Join(dir, "steading-from-rpm")
		Expect(os.WriteFile(bin, payload(rpm, "/usr/bin/steading"), 0o755)).To(Succeed())

		session, err := gexec.Start(exec.Command(bin, "version"), GinkgoWriter, GinkgoWriter)
		Expect(err).NotTo(HaveOccurred())
		Eventually(session).Should(gexec.Exit(0))
		Expect(string(session.Out.Contents())).To(Equal("steading version " + version + "\n"))
	})
})
