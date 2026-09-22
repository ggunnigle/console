# Build, test, and lint for steading.
#
# Tools come from mise.toml. Run `mise install` once; the shims put every
# tool used below on PATH. go:embed needs web/dist to exist before any Go
# command — build, vet, lint, test — will even compile, so web-dist is a
# prerequisite of all of them, not just of the binary.

BINARY := steading
E2E_BIN := $(CURDIR)/.e2e-bin
DAGGER_DIR ?= ../dagger
MILL_DIR ?= ../mill

.PHONY: all build web-dist lint typecheck-ts test services e2e check clean gen-protos check-protos bump-protos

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

# Builds dg and mill from sibling checkouts into .e2e-bin, for `make e2e`
# when neither is already on PATH (steading#6's local-dev provisioning
# path; CI takes a different one — see .github/workflows/check.yml). The
# versions actually built are whatever DAGGER_DIR/MILL_DIR have checked
# out, not the pin in web/e2e/versions.json: keeping a sibling checkout at
# the pinned commit is on the developer, the same as any other dependency.
services:
	@mkdir -p $(E2E_BIN)
	@test -d "$(DAGGER_DIR)" || { echo "services: $(DAGGER_DIR) not found — checkout github.com/ivy/dagger as a sibling of this repo, or set DAGGER_DIR" >&2; exit 1; }
	@test -d "$(MILL_DIR)" || { echo "services: $(MILL_DIR) not found — checkout github.com/ivy/mill as a sibling of this repo, or set MILL_DIR" >&2; exit 1; }
	cd "$(DAGGER_DIR)" && go build -trimpath -o $(E2E_BIN)/dg ./cmd/dg
	cd "$(MILL_DIR)" && go build -trimpath -o $(E2E_BIN)/mill ./cmd/mill

# The browser suite: a real postgres, dagger and mill of its own, a
# scripted run driven to done, and the built binary — against the binary
# build, not web-dist, since it drives cmd/steading itself.
# docs/adrs/006-real-services-under-every-test.md. dg and mill are
# PATH-first, at the versions pinned in web/e2e/versions.json: `make
# services` above or CI's GHCR pull (check.yml) puts them on PATH ahead of
# this when neither is there already, and services.ts only ever looks on
# PATH, so nothing downstream needs to know which of the two provided them.
e2e: build
	@PATH="$(E2E_BIN):$$PATH" sh -c 'command -v dg >/dev/null && command -v mill >/dev/null' || { \
		echo "e2e: dg and/or mill not on PATH. Run 'make services' (sibling ../dagger, ../mill checkouts), or install the versions pinned in web/e2e/versions.json." >&2; \
		exit 1; \
	}
	PATH="$(E2E_BIN):$$PATH" pnpm --dir web exec playwright test

# The gate before a commit, and what CI runs.
check: build lint test e2e

clean:
	rm -f $(BINARY)
	rm -rf web/dist
