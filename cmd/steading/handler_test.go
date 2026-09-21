package main_test

import (
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing/fstest"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"github.com/ivy/steading/internal/server"
)

// unixBackend starts a real HTTP server on a unix socket that records the
// last request it received, standing in for mill serve / dg serve.
type unixBackend struct {
	socket string
	server *http.Server

	method string
	path   string
	body   string
}

func startUnixBackend(dir, name string) *unixBackend {
	b := &unixBackend{socket: filepath.Join(dir, name)}
	ln, err := net.Listen("unix", b.socket)
	Expect(err).NotTo(HaveOccurred())
	b.server = &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		b.method, b.path, b.body = r.Method, r.URL.Path, string(body)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"SERVING"}`))
	})}
	go func() { _ = b.server.Serve(ln) }()
	return b
}

func (b *unixBackend) Close() { _ = b.server.Close() }

var _ = Describe("the mux", func() {
	var assets fstest.MapFS

	BeforeEach(func() {
		assets = fstest.MapFS{"index.html": &fstest.MapFile{Data: []byte("<html>the bundle</html>")}}
	})

	Context("in local mode", func() {
		It("proxies /mill/* to the mill socket, stripping the prefix and keeping the body intact", func() {
			dir := tempSocketDir()

			mill := startUnixBackend(dir, "mill.sock")
			DeferCleanup(mill.Close)
			dagger := startUnixBackend(dir, "dagger.sock")
			DeferCleanup(dagger.Close)

			cfg := localConfig()
			cfg.MillSocket, cfg.DaggerSocket = mill.socket, dagger.socket
			handler := server.NewHandler(cfg, assets)
			ts := httptest.NewServer(handler)
			DeferCleanup(ts.Close)

			resp, err := http.Post(ts.URL+"/mill/mill.v1.StoreService/Status", "application/json", strings.NewReader(`{"hello":"world"}`))
			Expect(err).NotTo(HaveOccurred())
			defer func() { _ = resp.Body.Close() }()
			respBody, _ := io.ReadAll(resp.Body)

			Expect(mill.method).To(Equal(http.MethodPost))
			Expect(mill.path).To(Equal("/mill.v1.StoreService/Status"))
			Expect(mill.body).To(Equal(`{"hello":"world"}`))
			Expect(string(respBody)).To(Equal(`{"status":"SERVING"}`))
			Expect(dagger.method).To(BeEmpty(), "the dagger backend should never have been dialed")
		})

		It("serves /config.json with the local-mode relative prefixes", func() {
			handler := server.NewHandler(localConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/config.json", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Body.String()).To(ContainSubstring(`"mill":"/mill"`))
			Expect(rec.Body.String()).To(ContainSubstring(`"dagger":"/dagger"`))
		})

		It("sets the CSP header on the bundle response", func() {
			handler := server.NewHandler(localConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Header().Get("Content-Security-Policy")).To(Equal(
				"default-src 'self'; connect-src /mill /dagger; frame-ancestors 'none'",
			))
		})
	})

	Context("in tailnet mode", func() {
		It("does not route /mill/*: the request 404s rather than dialing anything", func() {
			handler := server.NewHandler(tailnetConfig(), assets)
			req := httptest.NewRequest(http.MethodPost, "/mill/mill.v1.StoreService/Status", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Code).To(Equal(http.StatusNotFound))
		})

		It("serves /config.json with the two tailnet origins", func() {
			handler := server.NewHandler(tailnetConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/config.json", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Body.String()).To(ContainSubstring(`"mill":"https://mill.tail1234.ts.net"`))
			Expect(rec.Body.String()).To(ContainSubstring(`"dagger":"https://dagger.tail1234.ts.net"`))
		})
	})
})
