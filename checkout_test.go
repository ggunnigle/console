package steading_test

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"
	"github.com/onsi/gomega/gexec"
)

// checkout copies the working tree, tracked and untracked files alike, into
// a fresh directory. Ginkgo compiles each suite to a binary beside its
// package and removes it afterwards, so two runs over one tree would race on
// those files.
func checkout() string {
	GinkgoHelper()
	dir := GinkgoT().TempDir()
	cmd := exec.Command("sh", "-euc",
		`git ls-files -z --cached --others --exclude-standard | tar --null --files-from - -cf - | tar -C "$0" -xf -`, dir)
	cmd.Env = scratchEnv()
	session, err := gexec.Start(cmd, GinkgoWriter, GinkgoWriter)
	Expect(err).NotTo(HaveOccurred())
	Expect(session.Wait(time.Minute)).To(gexec.Exit(0))
	trustConfig(filepath.Join(dir, "mise.toml"))
	return dir
}

// trustConfig lets mise read the copied mise.toml at its new path, so the
// tools make invokes in the copy resolve to the pinned versions. Trust is
// per path; it is withdrawn when the copy is removed.
func trustConfig(path string) {
	GinkgoHelper()
	run := func(args ...string) {
		session, err := gexec.Start(exec.Command("mise", args...), GinkgoWriter, GinkgoWriter)
		Expect(err).NotTo(HaveOccurred())
		Expect(session.Wait(time.Minute)).To(gexec.Exit(0))
	}
	run("trust", "--quiet", path)
	DeferCleanup(run, "trust", "--quiet", "--untrust", path)
}

// makeTarget runs one make target in the given checkout and waits for it to
// exit. Every package compiles from the shared build cache, so a couple of
// minutes covers a cold golangci-lint run with margin.
func makeTarget(dir, target string, args ...string) *gexec.Session {
	GinkgoHelper()
	cmd := exec.Command("make", append([]string{target}, args...)...)
	cmd.Dir = dir
	cmd.Env = scratchEnv()
	session, err := gexec.Start(cmd, GinkgoWriter, GinkgoWriter)
	Expect(err).NotTo(HaveOccurred())
	return session.Wait(3 * time.Minute)
}

// scratchEnv is the environment for a subprocess that operates on a scratch
// checkout rather than the repository this suite runs from. Under a git
// hook the process inherits GIT_DIR, GIT_INDEX_FILE and the rest of git's
// GIT_* variables, and every git command a scratch-checkout subprocess runs
// — directly, or indirectly through a make target — would otherwise act on
// the real repository regardless of the subprocess's own working directory.
// make also exports a variable set on its own command line to every child
// process, so a make target run against the scratch checkout would
// otherwise inherit this suite's own DESTDIR or PACKAGE_ARCHES and write
// its package outside the checkout it was asked to build.
func scratchEnv(extra ...string) []string {
	drop := []string{"GIT_", "MAKEFLAGS=", "DESTDIR=", "PACKAGE_ARCHES="}
	env := os.Environ()
	clean := make([]string, 0, len(env)+len(extra))
next:
	for _, kv := range env {
		for _, prefix := range drop {
			if strings.HasPrefix(kv, prefix) {
				continue next
			}
		}
		clean = append(clean, kv)
	}
	return append(clean, extra...)
}
