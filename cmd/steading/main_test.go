package main_test

import (
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"path/filepath"
	"time"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	steading "github.com/ivy/steading/cmd/steading"
)

// startUnixStub is a bare unix listener with no HTTP server behind it — the
// binary must come up and answer / and /config.json without dialing it.
func startUnixStub(path string) net.Listener {
	ln, err := net.Listen("unix", path)
	Expect(err).NotTo(HaveOccurred())
	return ln
}

var _ = Describe("the binary, wired end to end in local mode", func() {
	It("serves / and /config.json with services.mill == \"/mill\"", func() {
		dir := tempSocketDir()

		millSock := filepath.Join(dir, "mill.sock")
		daggerSock := filepath.Join(dir, "dagger.sock")
		millLn := startUnixStub(millSock)
		DeferCleanup(func() { _ = millLn.Close() })
		daggerLn := startUnixStub(daggerSock)
		DeferCleanup(func() { _ = daggerLn.Close() })

		ctx, cancel := context.WithCancel(context.Background())
		DeferCleanup(cancel)

		addrCh := make(chan string, 1)
		go steading.Run(ctx,
			[]string{"--mode", "local", "--listen", "127.0.0.1:0", "--mill-socket", millSock, "--dagger-socket", daggerSock},
			io.Discard, io.Discard,
			func(addr string) { addrCh <- addr },
		)

		var addr string
		Eventually(addrCh, 5*time.Second).Should(Receive(&addr))

		resp, err := http.Get("http://" + addr + "/")
		Expect(err).NotTo(HaveOccurred())
		Expect(resp.StatusCode).To(Equal(http.StatusOK))
		_ = resp.Body.Close()

		resp, err = http.Get("http://" + addr + "/config.json")
		Expect(err).NotTo(HaveOccurred())
		defer func() { _ = resp.Body.Close() }()
		var doc struct {
			Services struct {
				Mill string `json:"mill"`
			} `json:"services"`
		}
		Expect(json.NewDecoder(resp.Body).Decode(&doc)).To(Succeed())
		Expect(doc.Services.Mill).To(Equal("/mill"))
	})
})
