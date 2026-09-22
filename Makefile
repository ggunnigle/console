# Build, test, and lint for steading.
#
# Tools come from mise.toml. Run `mise install` once; the shims put every
# tool used below on PATH. go:embed needs web/dist to exist before any Go
# command — build, vet, lint, test — will even compile, so web-dist is a
# prerequisite of all of them, not just of the binary.

BINARY := steading

.PHONY: all build web-dist lint typecheck-ts test e2e check clean

all: build

# The bundle, then the binary that embeds it.
build: web-dist
	go build -trimpath -o $(BINARY) ./cmd/steading

# The Vite build. Everything else that touches Go code depends on this
# existing, because cmd/steading embeds it.
web-dist:
	pnpm --dir web install --frozen-lockfile --prefer-offline
	pnpm --dir web run build

# go vet catches what golangci-lint's analyzers do not overlap with; gofmt
# and goimports are enforced through golangci-lint's formatters.
lint: web-dist
	go vet ./...
	golangci-lint run ./...
	$(MAKE) --no-print-directory typecheck-ts

# The bundle's own type check; web/src has no Go dependency, but the console
# is part of what a change here must not break.
typecheck-ts:
	pnpm --dir web exec tsc -b --noEmit

# Every spec: Vitest for web/src, Ginkgo (through go test) for the binary.
test: web-dist
	go test ./...
	pnpm --dir web test

# The browser suite: a real postgres, dagger and mill of its own, a
# scripted run driven to done, and the built binary — against the binary
# build, not web-dist, since it drives cmd/steading itself.
# docs/adrs/006-real-services-under-every-test.md.
e2e: build
	pnpm --dir web exec playwright test

# The gate before a commit, and what CI runs.
check: build lint test e2e

clean:
	rm -f $(BINARY)
	rm -rf web/dist
