package server

import (
	"fmt"
	"net/url"
	"strings"
)

// CSP builds the content security policy header from doc's own values, so
// it and the runtime document can never disagree about where the bundle may
// connect. docs/architecture.md §Security.
//
// 'self' is always granted, not just doc's services: the bundle fetches
// /config.json same-origin before it knows a mode, and in local mode
// Services.Mill/Dagger are same-origin paths too, which connect-src can
// only grant through 'self' — a source list has no path grain, so a bare
// "/mill" is not a valid source and a browser logs it and ignores it.
// Tailnet mode's services are absolute origins, which 'self' does not
// cover, so those are still listed explicitly.
func CSP(doc Document) string {
	origins := []string{"'self'"}
	for _, service := range []string{doc.Services.Mill, doc.Services.Dagger} {
		if u, err := url.Parse(service); err == nil && u.IsAbs() {
			origins = append(origins, service)
		}
	}
	return fmt.Sprintf("default-src 'self'; connect-src %s; frame-ancestors 'none'", strings.Join(origins, " "))
}
