// Package version reports the build's version.
//
// The value is injected at link time by the Makefile:
//
//	-ldflags "-X github.com/ivy/steading/internal/version.version=<version>"
//
// A build without the flag — go run, go test, a plain go build — reports
// the development placeholder below.
package version

// version is set through ldflags. It must stay an unexported package-level
// string variable for -X to reach it.
var version = "dev"

// Version returns the version of this build.
func Version() string {
	return version
}
