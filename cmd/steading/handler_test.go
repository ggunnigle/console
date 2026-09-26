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
// last request it received, standing in for mill serve / skift serve.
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
			skift := startUnixBackend(dir, "skift.sock")
			DeferCleanup(skift.Close)

			cfg := localConfig()
			cfg.MillSocket, cfg.SkiftSocket = mill.socket, skift.socket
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
			Expect(skift.method).To(BeEmpty(), "the skift backend should never have been dialed")
		})

		It("serves /config.json with the local-mode relative prefixes", func() {
			handler := server.NewHandler(localConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/config.json", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Body.String()).To(ContainSubstring(`"mill":"/mill"`))
			Expect(rec.Body.String()).To(ContainSubstring(`"skift":"/skift"`))
		})

		It("sets the CSP header on the bundle response", func() {
			handler := server.NewHandler(localConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Header().Get("Content-Security-Policy")).To(Equal(
				"default-src 'self'; connect-src 'self'; frame-ancestors 'none'",
			))
		})

		// The bundle is a single-page application: its routes are the
		// browser's, so a fresh load of one must get index.html, not a 404.
		It("serves index.html for a route the bundle owns, with the CSP header and no-cache", func() {
			handler := server.NewHandler(localConfig(), assets)
			for _, route := range []string{"/runs/01M3E86FG13VGDPXQVPMS46E3T", "/projects/steading/nodes/8", "/inbox"} {
				req := httptest.NewRequest(http.MethodGet, route, nil)
				rec := httptest.NewRecorder()
				handler.ServeHTTP(rec, req)
				Expect(rec.Code).To(Equal(http.StatusOK), route)
				Expect(rec.Body.String()).To(Equal("<html>the bundle</html>"), route)
				Expect(rec.Header().Get("Content-Type")).To(HavePrefix("text/html"), route)
				Expect(rec.Header().Get("Cache-Control")).To(Equal("no-cache"), route)
				Expect(rec.Header().Get("Content-Security-Policy")).NotTo(BeEmpty(), route)
			}
		})

		It("still serves a real file from the bundle, and 404s a missing asset", func() {
			assets["assets/app-abc123.js"] = &fstest.MapFile{Data: []byte("console.log('app')")}
			handler := server.NewHandler(localConfig(), assets)

			req := httptest.NewRequest(http.MethodGet, "/assets/app-abc123.js", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Code).To(Equal(http.StatusOK))
			Expect(rec.Body.String()).To(Equal("console.log('app')"))

			req = httptest.NewRequest(http.MethodGet, "/assets/app-deadbeef.js", nil)
			rec = httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Code).To(Equal(http.StatusNotFound), "a missing asset is a 404, never index.html parsed as script")
		})

		It("keeps /config.json and the proxies ahead of the fallback", func() {
			handler := server.NewHandler(localConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/config.json", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Header().Get("Content-Type")).To(Equal("application/json"))
			Expect(rec.Body.String()).To(ContainSubstring(`"mode":"local"`))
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

		It("serves index.html for a route the bundle owns, and never for a service prefix", func() {
			handler := server.NewHandler(tailnetConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/runs/01M3E86FG13VGDPXQVPMS46E3T", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Code).To(Equal(http.StatusOK))
			Expect(rec.Body.String()).To(Equal("<html>the bundle</html>"))

			req = httptest.NewRequest(http.MethodGet, "/skift/skift.v1.GraphService/GetNode", nil)
			rec = httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Code).To(Equal(http.StatusNotFound), "the bundle reaches skift on its own origin in tailnet mode")
		})

		It("serves /config.json with the two tailnet origins", func() {
			handler := server.NewHandler(tailnetConfig(), assets)
			req := httptest.NewRequest(http.MethodGet, "/config.json", nil)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			Expect(rec.Body.String()).To(ContainSubstring(`"mill":"https://mill.tail1234.ts.net"`))
			Expect(rec.Body.String()).To(ContainSubstring(`"skift":"https://skift.tail1234.ts.net"`))
		})
	})
})
