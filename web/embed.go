// Package dist embeds the built console bundle. The directive lives here,
// inside web/, because go:embed cannot reach a sibling directory from
// cmd/steading; internal/server imports FS to serve it.
package dist

import "embed"

//go:embed dist
var FS embed.FS
