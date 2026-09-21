package server

import (
	"encoding/json"
	"io/fs"
	"net/http"
)

// NewHandler builds the mux for cfg: the bundle at "/", the runtime
// document at "/config.json", and — only in local mode — the two proxy
// prefixes. assets is the bundle's file tree, rooted at index.html. cfg
// must already have passed Config.Validate.
func NewHandler(cfg Config, assets fs.FS) http.Handler {
	doc := NewDocument(cfg)
	csp := CSP(doc)

	mux := http.NewServeMux()
	mux.Handle("/", http.FileServerFS(assets))
	mux.HandleFunc("/config.json", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// doc is a fixed struct of strings; the only way Encode fails here
		// is a write error after headers are already sent, which the caller
		// can do nothing about.
		_ = json.NewEncoder(w).Encode(doc)
	})
	if cfg.Mode == Local {
		mux.Handle("/mill/", unixReverseProxy(cfg.MillSocket, "/mill"))
		mux.Handle("/dagger/", unixReverseProxy(cfg.DaggerSocket, "/dagger"))
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", csp)
		mux.ServeHTTP(w, r)
	})
}
