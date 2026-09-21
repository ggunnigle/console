package server

// Document is the runtime document the binary serves at GET /config.json,
// read by the bundle before its first render. docs/architecture.md §The
// runtime document.
type Document struct {
	Mode     Mode     `json:"mode"`
	Name     string   `json:"name"`
	Services Services `json:"services"`
}

// Services is the two addresses the bundle talks to: relative paths in
// local mode, full tailnet origins in tailnet mode.
type Services struct {
	Mill   string `json:"mill"`
	Dagger string `json:"dagger"`
}

// NewDocument builds the runtime document for cfg. cfg must already have
// passed Config.Validate.
func NewDocument(cfg Config) Document {
	doc := Document{Mode: cfg.Mode, Name: cfg.Name}
	switch cfg.Mode {
	case Local:
		doc.Services = Services{Mill: "/mill", Dagger: "/dagger"}
	case Tailnet:
		doc.Services = Services{
			Mill:   "https://" + cfg.MillHostname,
			Dagger: "https://" + cfg.DaggerHostname,
		}
	}
	return doc
}
