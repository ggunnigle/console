package server

import "fmt"

// CSP builds the content security policy header from doc's own values, so
// it and the runtime document can never disagree about where the bundle may
// connect. docs/architecture.md §Security.
func CSP(doc Document) string {
	return fmt.Sprintf("default-src 'self'; connect-src %s %s; frame-ancestors 'none'", doc.Services.Mill, doc.Services.Dagger)
}
