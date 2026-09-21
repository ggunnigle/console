# Build, test, and lint for steading.
#
# Tools come from mise.toml. Run `mise install` once; the shims put every
# tool used below on PATH. go:embed needs web/dist to exist before any Go
# command — build, vet, lint, test — will even compile, so web-dist is a
# prerequisite of all of them, not just of the binary.

BINARY := steading

.PHONY: all build web-dist lint typecheck-ts test check clean gen-protos check-protos bump-protos

all: build

# The bundle, then the binary that embeds it.
build: web-dist
	go build -trimpath -o $(BINARY) ./cmd/steading

# The Vite build. Everything else that touches Go code depends on this
# existing, because cmd/steading embeds it.
web-dist:
	pnpm --dir web install --frozen-lockfile --prefer-offline
	pnpm --dir web run build

# Regenerates web/src/gen from buf.gen.yaml's pinned git_repo inputs. Needs
# GitHub read access to steading-ai/mill and steading-ai/dagger.
gen-protos:
	buf generate

# Fails if the committed web/src/gen is not what the pinned inputs produce —
# catches a pin bump that regenerated locally but was never committed.
check-protos: gen-protos
	git diff --exit-code web/src/gen

# Moves buf.gen.yaml's two refs to each upstream's current default-branch
# head, regenerates, and reports what moved. See hack/bump-protos.sh.
bump-protos:
	hack/bump-protos.sh

# go vet catches what golangci-lint's analyzers do not overlap with; gofmt
# and goimports are enforced through golangci-lint's formatters.
lint: web-dist check-protos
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

# The gate before a commit, and what CI runs.
check: build lint test

clean:
	rm -f $(BINARY)
	rm -rf web/dist
